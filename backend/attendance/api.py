from datetime import date

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from academics.models import ClassArm, Term
from people.models import Student
from schools.permissions import Blocked, school_permission

from . import services
from .models import Mark, Register


def _date(value: str | None) -> date:
    if not value:
        return timezone.localdate()
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise Blocked("bad_date", "Dates look like 2026-12-11.")


@api_view(["GET"])
@permission_classes([school_permission("attendance.view")])
def overview(request):
    """The Attendance page for a day (today by default)."""
    on = _date(request.query_params.get("date"))
    return Response({"date": on, "classes": services.day_overview(request.school, on)})


@api_view(["GET", "POST"])
@permission_classes([school_permission("attendance.view")])
def register(request, arm_id: int, on: str):
    """GET: the register (everyone present if not taken yet).
    POST {"marks": {"<student id>": "absent" | "late" | "excused"}, "notes": {...}}:
    submit it. Only the form teacher or a teacher of the class."""
    arm = get_object_or_404(ClassArm.objects.select_related("level"), pk=arm_id, school=request.school)
    day = _date(on)
    if request.method == "POST":
        if not school_permission("attendance.take")().has_permission(request, None) or not services.can_take(request, arm):
            raise Blocked("not_your_class", "Only the form teacher or a teacher of this class can take its register.")
        raw = request.data.get("marks") or {}
        notes = request.data.get("notes") or {}
        try:
            marks = {int(k): str(v) for k, v in raw.items()}
            notes = {int(k): str(v) for k, v in notes.items()}
        except (TypeError, ValueError, AttributeError):
            raise Blocked("invalid", "marks is {student id: status}.")
        services.submit(request, arm, day, marks, notes)
    term = services.term_for(request.school, day)
    reg = Register.objects.filter(class_arm=arm, date=day).select_related("taken_by").first()
    marks = {m.student_id: m for m in reg.marks.all()} if reg else {}
    return Response({
        "class_arm": arm.pk, "class": str(arm), "date": day,
        "submitted": reg is not None,
        "is_late": reg.is_late if reg else False,
        "submitted_at": reg.submitted_at if reg else None,
        "taken_by": (reg.taken_by.get_full_name() or reg.taken_by.email) if reg and reg.taken_by_id else None,
        "students": [{"id": s.pk, "name": s.full_name, "admission_number": s.admission_number,
                      "status": marks[s.pk].status if s.pk in marks else Mark.Status.PRESENT,
                      "note": marks[s.pk].note if s.pk in marks else ""}
                     for s in services.roster(arm, term)],
    }, status=201 if request.method == "POST" else 200)


@api_view(["GET"])
@permission_classes([school_permission("attendance.view")])
def student(request, student_id: int):
    s = get_object_or_404(Student, pk=student_id, school=request.school)
    term_id = request.query_params.get("term")
    term = get_object_or_404(Term, pk=term_id, school=request.school) if term_id else services.term_for(request.school, timezone.localdate())
    return Response({**services.student_summary(s, term), "absent_streak": services.absent_streak(s), "term": str(term)})
