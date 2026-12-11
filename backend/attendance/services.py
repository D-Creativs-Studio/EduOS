from datetime import date, datetime

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Count, Q
from django.dispatch import Signal
from django.utils import timezone

from academics.models import ClassArm, Term
from audit.log import record
from audit.models import AuditEvent
from people.models import Enrolment, Staff, Student
from schools.models import SchoolConfig

from .models import Mark, Register

# For the workflow engine (PRD triggers attendance.marked, attendance.absent_streak).
register_submitted = Signal()  # sender=Register, absent=[Student]

ATTENDANCE = AuditEvent.Area.ATTENDANCE


def roster(class_arm: ClassArm, term: Term):
    """The students in a class arm this session, by surname."""
    return (Student.objects.filter(enrolments__class_arm=class_arm, enrolments__session=term.session_id,
                                   status=Student.Status.ACTIVE)
            .order_by("surname", "first_name").distinct())


def term_for(school, on: date) -> Term:
    term = (Term.objects.filter(school=school, starts_on__lte=on, ends_on__gte=on).select_related("session").first()
            or Term.objects.filter(school=school, is_current=True).select_related("session").first())
    if term is None:
        raise ValidationError("Set the term dates first.")
    return term


def can_take(request, class_arm: ClassArm) -> bool:
    """Teachers take registers for their form class or a class they teach."""
    staff = Staff.objects.filter(school=class_arm.school, user=request.user).first()
    if staff is None:
        return False
    return class_arm.form_teacher_id == staff.pk or class_arm.subjects.filter(teacher=staff).exists()


@transaction.atomic
def submit(request, class_arm: ClassArm, on: date, marks: dict[int, str], notes: dict[int, str] | None = None) -> Register:
    """Save the day's register. `marks` gives the status of anyone not
    present ({student_id: "absent" | "late" | "excused"}); everyone else on
    the roster is present."""
    today = timezone.localdate()
    if on > today:
        raise ValidationError("A register can't be taken for a day that hasn't come.")
    term = term_for(class_arm.school, on)
    students = list(roster(class_arm, term))
    ids = {s.pk for s in students}
    strangers = set(marks) - ids
    if strangers:
        raise ValidationError("Some of those students aren't in this class.")
    bad = {v for v in marks.values()} - {Mark.Status.ABSENT, Mark.Status.LATE, Mark.Status.EXCUSED, Mark.Status.PRESENT}
    if bad:
        raise ValidationError(f"Unknown attendance status: {', '.join(sorted(bad))}.")

    now = timezone.now()
    cutoff = SchoolConfig.for_school(class_arm.school).register_late_after
    late = on < today or timezone.localtime(now).time() > cutoff
    register, created = Register.objects.get_or_create(
        school=class_arm.school, class_arm=class_arm, date=on,
        defaults={"term": term, "taken_by": request.user if request.user.is_authenticated else None,
                  "submitted_at": now, "is_late": late})
    before = {}
    if not created:
        before = dict(register.marks.values_list("student_id", "status"))
        register.marks.all().delete()
        Register.objects.filter(pk=register.pk).update(submitted_at=now)

    notes = notes or {}
    Mark.objects.bulk_create(
        Mark(school=class_arm.school, register=register, student=s, status=marks.get(s.pk, Mark.Status.PRESENT),
             note=notes.get(s.pk, "")[:160])
        for s in students)

    absent = [s for s in students if marks.get(s.pk) == Mark.Status.ABSENT]
    present = sum(1 for s in students if marks.get(s.pk, Mark.Status.PRESENT) in (Mark.Status.PRESENT, Mark.Status.LATE))
    if created:
        record(request, "attendance.register_submitted",
               f"Submitted the {class_arm} register for {on:%d %b %Y}: {present} present, {len(absent)} absent",
               area=ATTENDANCE, school=class_arm.school, target=register)
    else:
        changed = [s for s in students if before.get(s.pk, "present") != marks.get(s.pk, Mark.Status.PRESENT)]
        if changed:
            record(request, "attendance.register_changed",
                   f"Changed the {class_arm} register for {on:%d %b %Y}: " +
                   ", ".join(f"{s.full_name} {before.get(s.pk, 'present')} → {marks.get(s.pk, 'present')}" for s in changed[:10]),
                   area=ATTENDANCE, school=class_arm.school, target=register)
    register_submitted.send(sender=Register, register=register, absent=absent)
    return register


def absent_streak(student: Student, upto: date | None = None) -> int:
    """School days in a row the student was absent, counting back from the
    latest register (days without a register, like weekends, are skipped)."""
    marks = (Mark.objects.filter(student=student, register__date__lte=upto or timezone.localdate())
             .order_by("-register__date").values_list("status", flat=True)[:60])
    streak = 0
    for status in marks:
        if status != Mark.Status.ABSENT:
            break
        streak += 1
    return streak


def student_summary(student: Student, term: Term) -> dict:
    """Days the school opened for the student's class, and days present."""
    marks = Mark.objects.filter(student=student, register__term=term)
    counts = marks.aggregate(
        days=Count("pk"),
        present=Count("pk", filter=Q(status__in=[Mark.Status.PRESENT, Mark.Status.LATE])),
        late=Count("pk", filter=Q(status=Mark.Status.LATE)),
        absent=Count("pk", filter=Q(status=Mark.Status.ABSENT)),
        excused=Count("pk", filter=Q(status=Mark.Status.EXCUSED)),
    )
    counted = counts["days"] - counts["excused"]
    counts["percent"] = round(100 * counts["present"] / counted) if counted else None
    return counts


def day_overview(school, on: date) -> list[dict]:
    """The Attendance page: each class arm's register for a day."""
    term = term_for(school, on)
    registers = {r.class_arm_id: r for r in Register.objects.filter(school=school, date=on)
                 .annotate(present=Count("marks", filter=Q(marks__status__in=["present", "late"])),
                           absent=Count("marks", filter=Q(marks__status="absent")),
                           late=Count("marks", filter=Q(marks__status="late")))}
    week_start = on.fromordinal(on.toordinal() - on.weekday())
    week = {row["register__class_arm"]: row for row in Mark.objects.filter(
        school=school, register__date__gte=week_start, register__date__lte=on).values("register__class_arm").annotate(
        total=Count("pk", filter=~Q(status="excused")), came=Count("pk", filter=Q(status__in=["present", "late"])))}
    out = []
    arms = ClassArm.objects.filter(school=school, is_active=True).select_related("level", "form_teacher")
    for arm in arms:
        reg = registers.get(arm.pk)
        w = week.get(arm.pk)
        out.append({
            "class_arm": arm.pk,
            "class": str(arm),
            "teacher": arm.form_teacher.full_name if arm.form_teacher_id else None,
            "state": "none" if reg is None else ("late" if reg.is_late else "done"),
            "marked_at": timezone.localtime(reg.submitted_at).strftime("%H:%M") if reg else None,
            "enrolled": roster(arm, term).count(),
            "present": reg.present if reg else 0,
            "absent": reg.absent if reg else 0,
            "late": reg.late if reg else 0,
            "week": round(100 * w["came"] / w["total"]) if w and w["total"] else None,
        })
    return out
