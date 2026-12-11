from django.core.exceptions import ValidationError
from django.db.models import Sum
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import serializers
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from academics.api import current_term
from academics.models import ClassArm, ClassSubject, Term
from attendance.services import roster
from audit.log import record
from audit.models import AuditEvent
from people.models import Student
from schools.api import SchoolViewSet
from schools.models import Role
from schools.permissions import Blocked, school_permission

from . import pdf, services
from .compute import class_results, ordinal
from .models import GradeBand, ReportExtra, ReportTemplate, ScoreComponent, ScoreSheet

LEADERS = {Role.PROPRIETOR, Role.PRINCIPAL, Role.HOD}
RESULTS = AuditEvent.Area.RESULTS


def leads(request) -> bool:
    return bool(LEADERS & set(request.roles))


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
    if "principal_comment" in data and not ({Role.PRINCIPAL, Role.PROPRIETOR} & set(request.roles)):
        raise Blocked("not_allowed", "Only the principal or proprietor writes the principal's comment.")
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
