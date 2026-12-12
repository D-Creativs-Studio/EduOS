from django.core.exceptions import ValidationError
from django.db.models import F, Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from academics.api import current_term
from academics.models import ClassArm, ClassSubject, Term
from approvals.api import approval_json
from approvals.models import ApprovalChain
from approvals.services import history_for
from attendance.services import roster
from audit.log import record
from audit.models import AuditEvent
from fees.money import kobo
from people.models import Enrolment, Student, StudentGuardian
from schools.api import SchoolViewSet
from schools.models import Role, SchoolConfig
from schools.permissions import Blocked, can, school_permission

from . import locks, pdf, services
from .compute import class_results, ordinal
from .models import GradeBand, ReportExtra, ReportTemplate, ResultLock, ScoreComponent, ScoreSheet

RESULTS = AuditEvent.Area.RESULTS


def leads(request) -> bool:
    """Sees every class's results, not just the ones they teach."""
    return can(request, "results.view_all")


class ComponentSerializer(serializers.ModelSerializer):
    class Meta:
        model = ScoreComponent
        fields = ["id", "name", "max_score", "order"]

    def validate(self, data):
        school = self.context["request"].school
        others = ScoreComponent.objects.filter(school=school)
        if self.instance is not None:
            others = others.exclude(pk=self.instance.pk)
        total = (others.aggregate(s=Sum("max_score"))["s"] or 0) + data.get("max_score", getattr(self.instance, "max_score", 0))
        if total > 100:
            raise serializers.ValidationError(f"The score parts would add up to {total}; they must make 100 at most.")
        if self.instance is not None and "max_score" in data:
            top = self.instance.scores.order_by("-value").values_list("value", flat=True).first()
            if top is not None and top > data["max_score"]:
                raise serializers.ValidationError(f"Some students already have {top} in this part.")
        return data


class ComponentViewSet(SchoolViewSet):
    queryset = ScoreComponent.objects.all()
    serializer_class = ComponentSerializer
    read_capability = "school.view"
    write_capability = "results.setup"
    audit_area = RESULTS


class BandSerializer(serializers.ModelSerializer):
    class Meta:
        model = GradeBand
        fields = ["id", "grade", "min_score", "remark"]


class BandViewSet(SchoolViewSet):
    queryset = GradeBand.objects.all()
    serializer_class = BandSerializer
    read_capability = "school.view"
    write_capability = "results.setup"
    audit_area = RESULTS


def _term(request) -> Term:
    term_id = request.query_params.get("term") or (request.data.get("term") if hasattr(request, "data") else None)
    if term_id:
        return get_object_or_404(Term, pk=term_id, school=request.school)
    term = current_term(request.school)
    if term is None:
        raise Blocked("no_term", "Set the current term first.")
    return term


def _arm(request) -> ClassArm:
    arm_id = request.query_params.get("class_arm")
    if not arm_id or not str(arm_id).isdigit():
        raise Blocked("invalid", "Say which class (class_arm).")
    return get_object_or_404(ClassArm.objects.select_related("level", "form_teacher"), pk=arm_id, school=request.school)


def _may_see_class(request, arm: ClassArm) -> None:
    if leads(request) or services.is_form_teacher(request, arm) or \
            ClassSubject.objects.filter(class_arm=arm, teacher__user=request.user).exists():
        return
    raise Blocked("not_your_class", "You can only see results for classes you teach.")


@api_view(["GET", "PUT"])
@permission_classes([school_permission("results.view")])
def template(request):
    obj, _ = ReportTemplate.objects.get_or_create(school=request.school)
    if request.method == "PUT":
        if not school_permission("results.setup")().has_permission(request, None):
            raise Blocked("not_allowed", "Your role can't do this.")
        obj.settings = request.data
        obj.save()
        record(request, "results.template_changed", "Changed the report card template", area=RESULTS)
    return Response(obj.merged())


@api_view(["GET"])
@permission_classes([school_permission("results.view")])
def sheets(request):
    """The Results page: each subject in each class this term, how far along
    it is. Teachers see their own subjects; leaders see all."""
    term = _term(request)
    subjects = ClassSubject.objects.filter(school=request.school).select_related("class_arm__level", "subject", "teacher")
    if not leads(request):
        subjects = subjects.filter(teacher__user=request.user)
    if request.query_params.get("class_arm", "").isdigit():
        subjects = subjects.filter(class_arm=request.query_params["class_arm"])
    states = {s.class_subject_id: s for s in ScoreSheet.objects.filter(term=term, class_subject__in=subjects)}
    components = ScoreComponent.objects.filter(school=request.school).count()
    out = []
    for cs in subjects.order_by("class_arm__level__order", "class_arm__name", "subject__name"):
        sheet = states.get(cs.pk)
        out.append({
            "class_subject": cs.pk, "class": str(cs.class_arm), "class_arm": cs.class_arm_id, "subject": cs.subject.name,
            "teacher": cs.teacher.full_name if cs.teacher_id else None,
            "status": sheet.status if sheet else "draft",
            "students": roster(cs.class_arm, term).count(),
            "scores_entered": sheet.scores.count() if sheet else 0,
            "scores_needed": roster(cs.class_arm, term).count() * components,
        })
    return Response({"term": {"id": term.pk, "name": str(term)}, "sheets": out})


@api_view(["GET", "PUT"])
@permission_classes([school_permission("results.view")])
def sheet(request, class_subject_id: int):
    """GET: the score grid. PUT {"scores": [{"student", "component", "value"}]}
    saves scores (the subject's teacher only, while not submitted)."""
    cs = get_object_or_404(ClassSubject.objects.select_related("class_arm__level", "subject"), pk=class_subject_id,
                           school=request.school)
    term = _term(request)
    mine = services.teaches(request, cs)
    if not (mine or leads(request)):
        raise Blocked("not_your_class", "You can only open subjects you teach.")
    sh = services.sheet_for(term, cs)
    if request.method == "PUT":
        if not mine or not school_permission("results.enter")().has_permission(request, None):
            raise Blocked("not_your_subject", "Only the subject's teacher can enter its scores.")
        entries = request.data.get("scores")
        if not isinstance(entries, list):
            raise Blocked("invalid", "scores is a list of {student, component, value}.")
        services.save_scores(request, sh, entries)
        sh.refresh_from_db()
    components = list(ScoreComponent.objects.filter(school=request.school))
    values = {(s.student_id, s.component_id): s.value for s in sh.scores.all()}
    return Response({
        "class_subject": cs.pk, "class": str(cs.class_arm), "subject": cs.subject.name, "term": str(term),
        "status": sh.status, "editable": sh.editable and mine, "returned_reason": sh.returned_reason,
        "approvals": [approval_json(a, request) for a in history_for(sh).order_by("-requested_at")],
        "components": [{"id": c.pk, "name": c.name, "max_score": c.max_score} for c in components],
        "students": [{"id": s.pk, "name": s.full_name, "admission_number": s.admission_number,
                      "scores": {str(c.pk): values.get((s.pk, c.pk)) for c in components},
                      "total": sum((values[(s.pk, c.pk)] for c in components if (s.pk, c.pk) in values), 0)}
                     for s in roster(cs.class_arm, term)],
    })


@api_view(["POST"])
@permission_classes([school_permission("results.enter")])
def submit_sheet(request, class_subject_id: int):
    cs = get_object_or_404(ClassSubject, pk=class_subject_id, school=request.school)
    if not services.teaches(request, cs):
        raise Blocked("not_your_subject", "Only the subject's teacher can submit its scores.")
    sh = services.submit(request, services.sheet_for(_term(request), cs))
    return Response({"status": sh.status, "submitted_at": sh.submitted_at})


@api_view(["POST"])
@permission_classes([school_permission("results.publish")])
def reopen_sheet(request, class_subject_id: int):
    """{reason}: send submitted, approved or published scores back to the teacher."""
    cs = get_object_or_404(ClassSubject, pk=class_subject_id, school=request.school)
    sh = services.reopen(request, services.sheet_for(_term(request), cs), str(request.data.get("reason", "")))
    return Response({"status": sh.status, "returned_reason": sh.returned_reason})


@api_view(["POST"])
@permission_classes([school_permission("results.publish")])
def publish(request):
    """{class_arm, term}: release a class's approved results to parents."""
    arm_id = request.data.get("class_arm")
    if not str(arm_id).isdigit():
        raise Blocked("invalid", "Say which class (class_arm).")
    arm = get_object_or_404(ClassArm, pk=arm_id, school=request.school)
    count = services.publish(request, arm, _term(request))
    return Response({"published": count})


@api_view(["GET"])
@permission_classes([school_permission("results.view")])
def broadsheet(request):
    """Every student's total in every subject for a class, with averages and positions."""
    arm, term = _arm(request), _term(request)
    _may_see_class(request, arm)
    res = class_results(arm, term)
    return Response({
        "class": str(arm), "term": str(term), "in_class": res["in_class"],
        "subjects": [{"class_subject": s["class_subject"], "subject": s["subject"], "status": s["status"],
                      "average": s["average"]} for s in res["subjects"]],
        "students": sorted([{
            "id": r["student"].pk, "name": r["student"].full_name, "average": r["average"], "total": r["total"],
            "position": ordinal(r["position"]) if r["position"] else None, "rank": r["position"],
            "scores": [x["total"] for x in r["subjects"]],
        } for r in res["students"]], key=lambda r: (r["rank"] is None, r["rank"] or 0, r["name"])),
    })


def _card_json(card):
    return {
        "student": {"id": card["student"].pk, "name": card["student"].full_name,
                    "admission_number": card["student"].admission_number, "age": card["age"],
                    "gender": card["student"].gender},
        "class": str(card["class_arm"]), "term": str(card["term"]),
        "subjects": [{**{k: v for k, v in s.items() if k != "scores"},
                      "scores": {str(k): v for k, v in s["scores"].items()},
                      "position": ordinal(s["position"]) if s["position"] else None} for s in card["subjects"]],
        "components": [{"id": c.pk, "name": c.name, "max_score": c.max_score} for c in card["components"]],
        "total": card["total"], "average": card["average"],
        "position": ordinal(card["position"]) if card["position"] else None, "in_class": card["in_class"],
        "attendance": card["attendance"], "affective": card["affective"], "psychomotor": card["psychomotor"],
        "teacher": card["teacher"], "teacher_comment": card["teacher_comment"],
        "principal_comment": card["principal_comment"], "fees_owed": card["fees_owed"], "next_term": card["next_term"],
        "on_hold": card.get("on_hold"),
    }


@api_view(["GET"])
@permission_classes([school_permission("results.view")])
def report_cards(request):
    """?class_arm=&term=[&student=][&file=pdf]. As PDF: one page per student."""
    arm, term = _arm(request), _term(request)
    _may_see_class(request, arm)
    students = None
    if request.query_params.get("student", "").isdigit():
        students = [get_object_or_404(Student, pk=request.query_params["student"], school=request.school)]
    cards = services.report_cards(arm, term, students)
    config = SchoolConfig.for_school(request.school)
    for card in cards:
        card["on_hold"] = locks.hold(card["student"], term, card["fees_owed"], config)
    if request.query_params.get("file") == "pdf":
        body = pdf.render(cards)
        name = f"report-cards-{arm}-{term.session.name}-term{term.number}".replace(" ", "-").replace("/", "-")
        if students:
            name = f"report-card-{students[0].admission_number}".replace("/", "-")
        record(request, "results.report_cards_downloaded", f"Downloaded {len(cards)} report cards for {arm}, {term}",
               area=RESULTS)
        response = HttpResponse(body, content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{name}.pdf"'
        return response
    return Response({"cards": [_card_json(c) for c in cards]})


@api_view(["PUT"])
@permission_classes([school_permission("results.view")])
def report_extra(request, student_id: int):
    """Comments and ratings on a student's report card. The form teacher
    writes the teacher's comment and ratings; the principal or proprietor
    writes the principal's comment."""
    student = get_object_or_404(Student, pk=student_id, school=request.school)
    term = _term(request)
    arm = services.class_of(student, term)
    if arm is None:
        raise Blocked("not_in_class", "The student isn't in a class this session.")
    extra, _ = ReportExtra.objects.get_or_create(school=request.school, term=term, student=student)
    data = request.data
    teacher_fields = {"teacher_comment", "ratings"} & set(data)
    if teacher_fields and not services.is_form_teacher(request, arm):
        raise Blocked("not_form_teacher", "Only the form teacher writes the teacher's comment and ratings.")
    if "principal_comment" in data and not can(request, "results.principal_comment"):
        raise Blocked("not_allowed", "Your role can't write the principal's comment.")
    for field in ("teacher_comment", "principal_comment"):
        if field in data:
            setattr(extra, field, str(data[field])[:2000])
    if "ratings" in data:
        extra.ratings = data["ratings"]
    try:
        extra.save()
    except ValidationError:
        raise
    record(request, "results.report_comment", f"Updated {student.full_name}'s report card comments", area=RESULTS,
           target=student)
    return Response({"teacher_comment": extra.teacher_comment, "principal_comment": extra.principal_comment,
                     "ratings": extra.ratings})



# --- holding results back while fees are owed (PRD FEE-06) -----------------

def _student(request, value) -> Student:
    if not str(value).isdigit():
        raise Blocked("invalid", "Say which student.")
    return get_object_or_404(Student, pk=value, school=request.school)


def _lock_json(lock: ResultLock) -> dict:
    return {"id": lock.pk, "student": lock.student_id, "term": lock.term_id, "reason": lock.reason,
            "until_paid": lock.until_paid, "source": lock.source, "locked_at": lock.created_at}


def _settings_json(config) -> dict:
    return {"approval_chain": config.results_chain_id,
            "approval_chain_name": config.results_chain.name if config.results_chain_id else None,
            "publish_when_approved": config.publish_results_when_approved,
            "lock_for_fees": config.lock_results_for_fees, "lock_min_owed": config.lock_results_min_owed}


@api_view(["GET", "PUT"])
@permission_classes([school_permission("school.view")])
def results_settings(request):
    """How this school runs results. PUT any of {approval_chain: chain id or
    null (no approval, the principal publishes), publish_when_approved,
    lock_for_fees, lock_min_owed: naira} (proprietor or principal)."""
    config = SchoolConfig.for_school(request.school)
    if request.method == "PUT":
        if not can(request, "results.setup"):
            raise Blocked("not_allowed", "Your role can't change how results work.")
        data, before = request.data, _settings_json(config)
        if "approval_chain" in data:
            if data["approval_chain"] is None:
                config.results_chain = None
            else:
                config.results_chain = get_object_or_404(ApprovalChain, pk=data["approval_chain"],
                                                         school=request.school, kind="results")
        for field, attr in (("publish_when_approved", "publish_results_when_approved"),
                            ("lock_for_fees", "lock_results_for_fees")):
            if field in data:
                if not isinstance(data[field], bool):
                    raise Blocked("invalid", f"{field} is true or false.")
                setattr(config, attr, data[field])
        if "lock_min_owed" in data:
            try:
                config.lock_results_min_owed = kobo(data["lock_min_owed"])
            except (TypeError, ValueError):
                raise Blocked("invalid", "lock_min_owed is an amount in naira, e.g. 5000.")
            if config.lock_results_min_owed < 0:
                raise Blocked("invalid", "lock_min_owed can't be below 0.")
        config.save()
        after = _settings_json(config)
        changed = ", ".join(k for k in after if after[k] != before[k])
        record(request, "results.settings_changed", f"Changed how results work ({changed or 'no change'})",
               area=RESULTS, before=str(before), after=str(after))
    return Response(_settings_json(config))


@api_view(["GET", "POST"])
@permission_classes([school_permission("results.lock")])
def holds(request):
    """GET ?term=[&class_arm=]: every student whose results are held now,
    and why. POST {student, term (blank: every term), reason, until_paid}:
    hold one student's results by hand."""
    if request.method == "POST":
        student = _student(request, request.data.get("student"))
        term = None
        if request.data.get("term") not in (None, ""):
            term = get_object_or_404(Term, pk=request.data["term"], school=request.school)
        made = locks.lock(request, student, term, str(request.data.get("reason", "")),
                          until_paid=bool(request.data.get("until_paid", False)))
        return Response(_lock_json(made), status=201)
    term = _term(request)
    enrolled = Enrolment.objects.filter(school=request.school, session=term.session_id).select_related("student", "class_arm__level")
    if request.query_params.get("class_arm", "").isdigit():
        enrolled = enrolled.filter(class_arm=request.query_params["class_arm"])
    students = [e.student for e in enrolled]
    owed = locks.owed_by_student(request.school, students)
    config = SchoolConfig.for_school(request.school)
    out = []
    for e in enrolled:
        why = locks.hold(e.student, term, owed.get(e.student_id, 0), config)
        if why:
            out.append({"student": e.student_id, "name": e.student.full_name, "class": str(e.class_arm), **why})
    return Response({"term": str(term), "rule": {"on": config.lock_results_for_fees,
                                                  "min_owed": config.lock_results_min_owed}, "held": out})


@api_view(["POST"])
@permission_classes([school_permission("results.lock")])
def unlock(request):
    """{student, term, reason}: let one family see a term's results although
    fees are owed."""
    student = _student(request, request.data.get("student"))
    term = _term(request)
    made = locks.unlock(request, student, term, str(request.data.get("reason", "")))
    return Response({"student": student.pk, "term": term.pk, "reason": made.reason}, status=201)


# --- what parents and students see -------------------------------------------

def _my_students(request):
    if Role.PARENT in request.roles:
        ids = StudentGuardian.objects.filter(school=request.school, guardian__user=request.user).values("student")
        return Student.objects.filter(school=request.school, pk__in=ids)
    return Student.objects.filter(school=request.school, user=request.user)


def _published_terms(student):
    return (Term.objects.filter(score_sheets__status=ScoreSheet.Status.PUBLISHED,
                                score_sheets__class_subject__class_arm__enrolments__student=student,
                                score_sheets__class_subject__class_arm__enrolments__session=F("session"))
            .select_related("session").distinct().order_by("-session__starts_on", "-number"))


@api_view(["GET"])
@permission_classes([school_permission("results.own")])
def my_results(request):
    """A parent's children (or a student themselves), each term with
    results out, and whether they are on hold."""
    out = []
    config = SchoolConfig.for_school(request.school)
    for student in _my_students(request):
        terms = []
        for term in _published_terms(student):
            terms.append({"term": term.pk, "name": str(term), "on_hold": locks.hold(student, term, config=config)})
        out.append({"student": student.pk, "name": student.full_name, "terms": terms})
    return Response({"students": out})


@api_view(["GET"])
@permission_classes([school_permission("results.own")])
def my_report_card(request, student_id: int):
    """?term=[&file=pdf]. Only published results, and only when not on hold."""
    student = get_object_or_404(_my_students(request), pk=student_id)
    term = _term(request)
    why = locks.hold(student, term)
    if why:
        raise Blocked(why["code"], why["message"])
    arm = services.class_of(student, term)
    cards = services.report_cards(arm, term, [student], statuses=[ScoreSheet.Status.PUBLISHED]) if arm else []
    if not cards or not cards[0]["subjects"]:
        raise Blocked("not_published", "This term's results aren't out yet.")
    record(request, "results.viewed_by_family", f"Viewed {student.full_name}'s report card for {term}",
           area=RESULTS, target=student)
    if request.query_params.get("file") == "pdf":
        response = HttpResponse(pdf.render(cards), content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="report-card-{student.admission_number}.pdf"'
        return response
    return Response(_card_json(cards[0]))
