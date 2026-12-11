"""
Working out a class's results: subject totals, grades, positions (ties share
a place: 1st, 2nd, 2nd, 4th), class averages, and the comment for a
student's average.
"""

from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal

from academics.models import ClassSubject
from attendance.services import roster

from .models import GradeBand, Score, ScoreComponent, ScoreSheet


def ordinal(n: int) -> str:
    if 10 <= n % 100 <= 20:
        suffix = "th"
    else:
        suffix = {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
    return f"{n}{suffix}"


def rank(values: dict) -> dict:
    """{key: value} -> {key: position}, highest first, ties sharing a place."""
    ordered = sorted(((v, k) for k, v in values.items() if v is not None), key=lambda x: -x[0])
    positions, last, place = {}, None, 0
    for i, (value, key) in enumerate(ordered, start=1):
        if value != last:
            place, last = i, value
        positions[key] = place
    return positions


def one_dp(value) -> Decimal | None:
    return None if value is None else Decimal(value).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)


def grade_for(total, bands: list[GradeBand]) -> tuple[str, str]:
    if total is None:
        return "", ""
    for band in bands:  # highest first
        if total >= band.min_score:
            return band.grade, band.remark
    return "", ""


def comment_for(average, bands: list[dict]) -> str:
    if average is None:
        return ""
    for band in sorted(bands, key=lambda b: -b["min"]):
        if average >= band["min"]:
            return band["text"]
    return ""


def class_results(class_arm, term, statuses=None) -> dict:
    """Everything for a broadsheet or a class's report cards. `statuses`
    limits which score sheets count (e.g. only approved ones for parents)."""
    school = class_arm.school
    components = list(ScoreComponent.objects.filter(school=school))
    bands = list(GradeBand.objects.filter(school=school))
    subjects = list(ClassSubject.objects.filter(class_arm=class_arm).select_related("subject", "teacher")
                    .order_by("subject__name"))
    sheets = {s.class_subject_id: s for s in ScoreSheet.objects.filter(term=term, class_subject__in=subjects)}
    counted = {cs_id for cs_id, sheet in sheets.items() if statuses is None or sheet.status in statuses}
    students = list(roster(class_arm, term))

    raw = defaultdict(dict)  # (student, class_subject) -> {component: value}
    for score in Score.objects.filter(sheet__in=[sheets[c] for c in counted], student__in=students) \
            .select_related("sheet").only("student_id", "component_id", "value", "sheet__class_subject_id"):
        raw[(score.student_id, score.sheet.class_subject_id)][score.component_id] = score.value

    totals = {}  # (student, cs) -> Decimal total
    for key, parts in raw.items():
        totals[key] = sum(parts.values(), Decimal(0))

    subject_rows = []
    for cs in subjects:
        per_student = {s.pk: totals.get((s.pk, cs.pk)) for s in students}
        present = [v for v in per_student.values() if v is not None]
        sheet = sheets.get(cs.pk)
        subject_rows.append({
            "class_subject": cs.pk,
            "subject": cs.subject.name,
            "teacher": cs.teacher.full_name if cs.teacher_id else None,
            "status": sheet.status if sheet else ScoreSheet.Status.DRAFT,
            "counted": cs.pk in counted,
            "scored": len(present),
            "average": one_dp(sum(present) / len(present)) if present else None,
            "positions": rank(per_student),
        })

    student_rows = []
    averages = {}
    for s in students:
        subject_results = []
        for row in subject_rows:
            total = totals.get((s.pk, row["class_subject"]))
            grade, remark = grade_for(total, bands)
            parts = raw.get((s.pk, row["class_subject"]), {})
            subject_results.append({
                "class_subject": row["class_subject"],
                "subject": row["subject"],
                "scores": {c.pk: parts.get(c.pk) for c in components},
                "total": total,
                "grade": grade,
                "remark": remark,
                "position": row["positions"].get(s.pk),
                "class_average": row["average"],
            })
        done = [r["total"] for r in subject_results if r["total"] is not None]
        average = one_dp(sum(done) / len(done)) if done else None
        averages[s.pk] = average
        student_rows.append({"student": s, "subjects": subject_results, "total": sum(done, Decimal(0)) if done else None,
                             "subjects_taken": len(done), "average": average})
    positions = rank(averages)
    for row in student_rows:
        row["position"] = positions.get(row["student"].pk)

    return {
        "class_arm": class_arm, "term": term, "components": components, "bands": bands,
        "subjects": subject_rows, "students": student_rows, "in_class": len(students),
    }
