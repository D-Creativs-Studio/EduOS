"""
Scores and report cards (PRD CORE-05, CORE-06).

  ScoreComponent  the school's split of 100: First test 20, Second test 20, Exam 60
  GradeBand       the school's grade scale, e.g. WAEC A1 (75+) to F9
  ScoreSheet      one subject in one class arm for a term; a teacher fills it
                  in and submits it, then it goes through approval
  Score           one student's mark for one component
  ReportExtra     the form teacher's and principal's comments and the
                  behaviour and skills ratings for a student's report card
  ReportTemplate  how the school's report card looks
"""

from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from schools.models import TenantModel

WAEC_BANDS = [("A1", 75, "Excellent"), ("B2", 70, "Very good"), ("B3", 65, "Good"), ("C4", 60, "Credit"),
              ("C5", 55, "Credit"), ("C6", 50, "Credit"), ("D7", 45, "Pass"), ("E8", 40, "Pass"), ("F9", 0, "Fail")]
DEFAULT_SPLIT = [("First test (CA 1)", 20), ("Second test (CA 2)", 20), ("Exam", 60)]


class ScoreComponent(TenantModel):
    name = models.CharField(max_length=60)
    max_score = models.PositiveSmallIntegerField()
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "pk"]
        constraints = [
            models.UniqueConstraint(fields=["school", "name"], name="unique_component_name"),
            models.CheckConstraint(condition=Q(max_score__gt=0, max_score__lte=100), name="component_max_1_to_100"),
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.max_score})"


class GradeBand(TenantModel):
    grade = models.CharField(max_length=4)
    min_score = models.PositiveSmallIntegerField(help_text="Lowest total out of 100 for this grade.")
    remark = models.CharField(max_length=40, blank=True)

    class Meta:
        ordering = ["-min_score"]
        constraints = [
            models.UniqueConstraint(fields=["school", "grade"], name="unique_grade"),
            models.UniqueConstraint(fields=["school", "min_score"], name="unique_grade_floor"),
            models.CheckConstraint(condition=Q(min_score__lte=100), name="grade_floor_max_100"),
        ]

    def __str__(self) -> str:
        return f"{self.grade} ({self.min_score}+)"


def set_up_defaults(school) -> None:
    """A new school starts with the usual split and the WAEC scale."""
    if not ScoreComponent.objects.filter(school=school).exists():
        ScoreComponent.objects.bulk_create(
            ScoreComponent(school=school, name=n, max_score=m, order=i) for i, (n, m) in enumerate(DEFAULT_SPLIT))
    if not GradeBand.objects.filter(school=school).exists():
        GradeBand.objects.bulk_create(GradeBand(school=school, grade=g, min_score=m, remark=r) for g, m, r in WAEC_BANDS)


class ScoreSheet(TenantModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"         # waiting for approval
        RETURNED = "returned", "Sent back"          # needs correcting
        APPROVED = "approved", "Approved"           # passed every approval step
        PUBLISHED = "published", "Published"        # parents can see it

    term = models.ForeignKey("academics.Term", on_delete=models.PROTECT, related_name="score_sheets")
    class_subject = models.ForeignKey("academics.ClassSubject", on_delete=models.PROTECT, related_name="score_sheets")
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.DRAFT)
    submitted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    submitted_at = models.DateTimeField(null=True, blank=True)
    returned_reason = models.CharField(max_length=255, blank=True)
    published_at = models.DateTimeField(null=True, blank=True)
    published_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["term", "class_subject"], name="one_sheet_per_subject_term")]

    def __str__(self) -> str:
        return f"{self.class_subject}, {self.term}"

    @property
    def editable(self) -> bool:
        return self.status in (self.Status.DRAFT, self.Status.RETURNED)


class Score(TenantModel):
    sheet = models.ForeignKey(ScoreSheet, on_delete=models.CASCADE, related_name="scores")
    student = models.ForeignKey("people.Student", on_delete=models.CASCADE, related_name="scores")
    component = models.ForeignKey(ScoreComponent, on_delete=models.PROTECT, related_name="scores")
    value = models.DecimalField(max_digits=5, decimal_places=1)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["sheet", "student", "component"], name="one_score_per_component"),
            models.CheckConstraint(condition=Q(value__gte=0), name="score_not_negative"),
        ]

    def __str__(self) -> str:
        return f"{self.student} {self.component.name}: {self.value}"

    def save(self, *args, **kwargs):
        if self.value is not None and Decimal(self.value) > self.component.max_score:
            raise ValidationError(f"{self.component.name} is out of {self.component.max_score}.")
        super().save(*args, **kwargs)


class ReportExtra(TenantModel):
    term = models.ForeignKey("academics.Term", on_delete=models.CASCADE, related_name="+")
    student = models.ForeignKey("people.Student", on_delete=models.CASCADE, related_name="report_extras")
    teacher_comment = models.TextField(blank=True)
    principal_comment = models.TextField(blank=True, help_text="Blank: the comment for the student's average is used.")
    ratings = models.JSONField(default=dict, blank=True, help_text='e.g. {"Punctuality": 5, "Handwriting": 4}, 1 to 5.')

    class Meta:
        constraints = [models.UniqueConstraint(fields=["term", "student"], name="one_report_extra_per_term")]

    def clean(self):
        if not isinstance(self.ratings, dict) or any(
                not isinstance(v, int) or not 1 <= v <= 5 for v in self.ratings.values()):
            raise ValidationError({"ratings": "Each rating is a whole number from 1 to 5."})

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)


TEMPLATE_DEFAULTS = {
    "header": "centred",            # centred | left | banner
    "colour": "brand",              # brand | mono
    "title": "Termly report card",
    "show": {"photo": True, "position": True, "subjectPosition": False, "classAverage": True, "attendance": True,
             "affective": True, "psychomotor": True, "gradeKey": True, "fees": True, "nextTerm": True},
    "principalName": "",
    "autoComment": True,
    "comments": [
        {"min": 70, "text": "An excellent result. Keep up the hard work and good conduct."},
        {"min": 55, "text": "A good result. With more focus, even better grades are within reach."},
        {"min": 40, "text": "A fair result. More effort is needed, especially in weaker subjects."},
        {"min": 0, "text": "This result is below expectation. Please see the form teacher to agree a plan."},
    ],
    "footer": "This report card is not valid without the school stamp and the principal's signature.",
}


class ReportTemplate(models.Model):
    """The school's report card design, the same settings as the frontend's
    report card template page."""

    school = models.OneToOneField("schools.School", on_delete=models.CASCADE, related_name="report_template")
    settings = models.JSONField(default=dict)
    updated_at = models.DateTimeField(auto_now=True)

    def merged(self) -> dict:
        saved = self.settings or {}
        return {**TEMPLATE_DEFAULTS, **saved, "show": {**TEMPLATE_DEFAULTS["show"], **saved.get("show", {})}}

    def clean(self):
        s = self.settings or {}
        unknown = set(s) - set(TEMPLATE_DEFAULTS)
        if unknown:
            raise ValidationError(f"Unknown report card settings: {', '.join(sorted(unknown))}.")
        if s.get("header", "centred") not in ("centred", "left", "banner"):
            raise ValidationError("header is centred, left or banner.")
        if s.get("colour", "brand") not in ("brand", "mono"):
            raise ValidationError("colour is brand or mono.")
        if set(s.get("show", {})) - set(TEMPLATE_DEFAULTS["show"]):
            raise ValidationError("Unknown section in show.")
        for band in s.get("comments", []):
            if not isinstance(band, dict) or not isinstance(band.get("min"), (int, float)) or not isinstance(band.get("text"), str):
                raise ValidationError("Each comment needs a min score and text.")

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)


class ResultLock(TenantModel):
    """Results held back for one student by hand or by a workflow (PRD
    lock_feature), on top of the school's fee rule. until_paid locks lift
    themselves once the student owes nothing."""

    class Source(models.TextChoices):
        STAFF = "staff", "Staff"
        WORKFLOW = "workflow", "Workflow"

    student = models.ForeignKey("people.Student", on_delete=models.CASCADE, related_name="result_locks")
    term = models.ForeignKey("academics.Term", on_delete=models.CASCADE, null=True, blank=True, related_name="+",
                             help_text="Blank: every term.")
    reason = models.CharField(max_length=255)
    until_paid = models.BooleanField(default=False)
    source = models.CharField(max_length=8, choices=Source.choices, default=Source.STAFF)
    locked_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    lifted_at = models.DateTimeField(null=True, blank=True)
    lifted_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    lift_reason = models.CharField(max_length=255, blank=True)

    class Meta:
        indexes = [models.Index(fields=["student", "lifted_at"])]

    def __str__(self) -> str:
        return f"{self.student}: {self.reason}"


class ResultUnlock(TenantModel):
    """The proprietor, principal or bursar let one student's family see a
    term's results although fees are owed (PRD US-03), with a reason."""

    student = models.ForeignKey("people.Student", on_delete=models.CASCADE, related_name="result_unlocks")
    term = models.ForeignKey("academics.Term", on_delete=models.CASCADE, related_name="+")
    reason = models.CharField(max_length=255)
    unlocked_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    revoked_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["student", "term", "revoked_at"])]

    def __str__(self) -> str:
        return f"{self.student}, {self.term}: {self.reason}"
