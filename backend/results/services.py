from datetime import date
from decimal import Decimal, InvalidOperation

from django.core.exceptions import ValidationError
from django.db import transaction
from django.dispatch import Signal
from django.utils import timezone

from academics.models import ClassSubject, Term
from attendance.services import roster, student_summary
from audit.log import record
from audit.models import AuditEvent
from fees.models import Invoice
from fees.services import with_balances
from people.models import Enrolment, Staff, Student
from schools.models import SchoolConfig

from .compute import class_results, comment_for
from .models import ReportExtra, ReportTemplate, Score, ScoreComponent, ScoreSheet

# For the workflow engine (PRD trigger scores.submitted).
sheet_submitted = Signal()  # sender=ScoreSheet, sheet=...

RESULTS = AuditEvent.Area.RESULTS


def staff_for(request, school) -> Staff | None:
    return Staff.objects.filter(school=school, user=request.user).first() if request.user.is_authenticated else None


def teaches(request, class_subject: ClassSubject) -> bool:
    staff = staff_for(request, class_subject.school)
    return staff is not None and class_subject.teacher_id == staff.pk


def is_form_teacher(request, class_arm) -> bool:
    staff = staff_for(request, class_arm.school)
    return staff is not None and class_arm.form_teacher_id == staff.pk


def sheet_for(term: Term, class_subject: ClassSubject) -> ScoreSheet:
    sheet, _ = ScoreSheet.objects.get_or_create(school=term.school, term=term, class_subject=class_subject)
    return sheet


def _number(value) -> Decimal | None:
    if value in (None, ""):
        return None
    try:
        number = Decimal(str(value))
    except InvalidOperation:
        raise ValidationError(f"{value!r} isn't a number.")
    if number < 0 or number != number.quantize(Decimal("0.1")):
        raise ValidationError("Scores are 0 or more, with at most one decimal place (e.g. 17.5).")
    return number


@transaction.atomic
def save_scores(request, sheet: ScoreSheet, entries: list[dict]) -> int:
    """entries: [{"student": id, "component": id, "value": 17.5 or null}].
    A null clears the score. Returns how many changed."""
    if not sheet.editable:
        raise ValidationError("These scores have been submitted. Ask for them to be sent back to change them.")
    students = {s.pk for s in roster(sheet.class_subject.class_arm, sheet.term)}
    components = {c.pk: c for c in ScoreComponent.objects.filter(school=sheet.school)}
    existing = {(s.student_id, s.component_id): s for s in sheet.scores.all()}
    changed = 0
    for entry in entries:
        sid, cid = entry.get("student"), entry.get("component")
        if sid not in students:
            raise ValidationError("A student in the scores isn't in this class.")
        if cid not in components:
            raise ValidationError("Unknown score part.")
        value = _number(entry.get("value"))
        if value is not None and value > components[cid].max_score:
            raise ValidationError(f"{components[cid].name} is out of {components[cid].max_score}.")
        current = existing.get((sid, cid))
        if value is None:
            if current is not None:
                current.delete()
                changed += 1
        elif current is None:
            Score.objects.create(school=sheet.school, sheet=sheet, student_id=sid, component=components[cid], value=value)
            changed += 1
        elif current.value != value:
            Score.objects.filter(pk=current.pk).update(value=value)
            changed += 1
    if changed:
        record(request, "results.scores_saved", f"Saved {changed} scores for {sheet}", area=RESULTS,
               school=sheet.school, target=sheet)
    return changed


def missing(sheet: ScoreSheet) -> list[str]:
    """Students still missing a score part."""
    components = list(ScoreComponent.objects.filter(school=sheet.school).values_list("pk", flat=True))
    have = set(sheet.scores.values_list("student_id", "component_id"))
    return [s.full_name for s in roster(sheet.class_subject.class_arm, sheet.term)
            if any((s.pk, c) not in have for c in components)]


@transaction.atomic
def submit(request, sheet: ScoreSheet) -> ScoreSheet:
    if not sheet.editable:
        raise ValidationError("These scores are already submitted.")
    gaps = missing(sheet)
    if gaps:
        shown = ", ".join(gaps[:5]) + (f" and {len(gaps) - 5} more" if len(gaps) > 5 else "")
        raise ValidationError(f"Some scores are missing: {shown}. Enter 0 for a missed test.")
    ScoreSheet.objects.filter(pk=sheet.pk).update(status=ScoreSheet.Status.SUBMITTED, submitted_at=timezone.now(),
                                                  submitted_by=request.user, returned_reason="")
    sheet.refresh_from_db()
    record(request, "results.submitted", f"Submitted {sheet} for approval", area=RESULTS, school=sheet.school, target=sheet)
    sheet_submitted.send(sender=ScoreSheet, sheet=sheet)
    return sheet


def student_balance(student: Student) -> int:
    rows = with_balances(Invoice.objects.filter(student=student, status=Invoice.Status.ISSUED))
    return sum(max(r.balance_due, 0) for r in rows)


def next_term_start(term: Term) -> date | None:
    after = term.ends_on or term.starts_on
    if after is None:
        return None
    nxt = Term.objects.filter(school=term.school, starts_on__gt=after).order_by("starts_on").first()
    return nxt.starts_on if nxt else None


def age_on(born: date | None, on: date) -> int | None:
    if born is None:
        return None
    return on.year - born.year - ((on.month, on.day) < (born.month, born.day))


def report_cards(class_arm, term, students=None, statuses=None) -> list[dict]:
    """Everything printed on the report cards for a class (or some of its
    students). `statuses` limits which score sheets count."""
    school = class_arm.school
    results = class_results(class_arm, term, statuses)
    template = ReportTemplate.objects.filter(school=school).first()
    settings = template.merged() if template else ReportTemplate(school=school).merged()
    config = SchoolConfig.for_school(school)
    extras = {e.student_id: e for e in ReportExtra.objects.filter(term=term, student__in=[r["student"] for r in results["students"]])}
    begins = next_term_start(term)
    wanted = None if students is None else {s.pk for s in students}
    on = term.ends_on or timezone.localdate()
    cards = []
    for row in results["students"]:
        student = row["student"]
        if wanted is not None and student.pk not in wanted:
            continue
        extra = extras.get(student.pk)
        principal = (extra.principal_comment if extra and extra.principal_comment else
                     comment_for(row["average"], settings["comments"]) if settings["autoComment"] else "")
        ratings = extra.ratings if extra else {}
        cards.append({
            "school": school,
            "settings": settings,
            "term": term,
            "class_arm": class_arm,
            "student": student,
            "age": age_on(student.date_of_birth, on),
            "components": results["components"],
            "bands": results["bands"],
            "subjects": [s for s in row["subjects"] if s["total"] is not None],
            "total": row["total"],
            "average": row["average"],
            "position": row["position"],
            "in_class": results["in_class"],
            "attendance": student_summary(student, term),
            "affective": [(t, ratings.get(t)) for t in config.affective_traits],
            "psychomotor": [(t, ratings.get(t)) for t in config.psychomotor_traits],
            "teacher": class_arm.form_teacher.full_name if class_arm.form_teacher_id else "",
            "teacher_comment": extra.teacher_comment if extra else "",
            "principal_comment": principal,
            "fees_owed": student_balance(student),
            "next_term": begins,
        })
    return cards


def class_of(student: Student, term: Term):
    enrolment = Enrolment.objects.filter(student=student, session=term.session_id).select_related("class_arm__level", "class_arm__form_teacher").first()
    return enrolment.class_arm if enrolment else None
