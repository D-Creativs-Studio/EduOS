"""
How a school's year and classes are laid out: sessions (2026/2027) with three
terms, levels (JSS1) with arms (JSS1 A, SS1 Science), and subjects taught in
each arm.
"""

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q

from schools.models import TenantModel


class AcademicSession(TenantModel):
    name = models.CharField(max_length=9, help_text="e.g. 2026/2027")
    starts_on = models.DateField()
    ends_on = models.DateField()

    class Meta:
        ordering = ["-starts_on"]
        constraints = [
            models.UniqueConstraint(fields=["school", "name"], name="unique_session_name"),
            models.CheckConstraint(condition=Q(ends_on__gt=F("starts_on")), name="session_ends_after_start"),
        ]

    def __str__(self) -> str:
        return self.name


class Term(TenantModel):
    class Number(models.IntegerChoices):
        FIRST = 1, "First term"
        SECOND = 2, "Second term"
        THIRD = 3, "Third term"

    session = models.ForeignKey(AcademicSession, on_delete=models.CASCADE, related_name="terms")
    number = models.PositiveSmallIntegerField(choices=Number.choices)
    starts_on = models.DateField(null=True, blank=True)
    ends_on = models.DateField(null=True, blank=True)
    is_current = models.BooleanField(default=False)
    fees_due_on = models.DateField(null=True, blank=True, help_text="When this term's fees are due.")

    class Meta:
        ordering = ["session__starts_on", "number"]
        constraints = [
            models.UniqueConstraint(fields=["session", "number"], name="one_term_per_number"),
            # Only one current term per school.
            models.UniqueConstraint(fields=["school"], condition=Q(is_current=True), name="one_current_term"),
        ]

    def __str__(self) -> str:
        return f"{self.get_number_display()}, {self.session}"

    def clean(self):
        if self.starts_on and self.ends_on and self.ends_on <= self.starts_on:
            raise ValidationError({"ends_on": "The term must end after it starts."})
        if self.session_id and self.starts_on and self.ends_on:
            s = self.session
            if self.starts_on < s.starts_on or self.ends_on > s.ends_on:
                raise ValidationError("Term dates must fall inside the session.")

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)


class Level(TenantModel):
    name = models.CharField(max_length=40, help_text="e.g. JSS1, Primary 4")
    order = models.PositiveSmallIntegerField(default=0, help_text="Lower comes first; used for promotion.")

    class Meta:
        ordering = ["order", "name"]
        constraints = [models.UniqueConstraint(fields=["school", "name"], name="unique_level_name")]

    def __str__(self) -> str:
        return self.name


class ClassArm(TenantModel):
    level = models.ForeignKey(Level, on_delete=models.PROTECT, related_name="arms")
    name = models.CharField(max_length=40, help_text="e.g. A, Science")
    form_teacher = models.ForeignKey(
        "people.Staff", on_delete=models.SET_NULL, null=True, blank=True, related_name="form_classes",
        help_text="Manages this class's register and report cards.",
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["level__order", "name"]
        constraints = [models.UniqueConstraint(fields=["level", "name"], name="unique_arm_in_level")]

    def __str__(self) -> str:
        return f"{self.level.name} {self.name}"


class Subject(TenantModel):
    name = models.CharField(max_length=80)
    code = models.CharField(max_length=10, blank=True, help_text="e.g. MTH")
    department = models.CharField(max_length=80, blank=True,
                                  help_text="e.g. Sciences. Its heads of department approve its scores; blank: any HOD.")

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["school", "name"], name="unique_subject_name")]

    def __str__(self) -> str:
        return self.name


class ClassSubject(TenantModel):
    """A subject taught in a class arm, and who teaches it."""

    class_arm = models.ForeignKey(ClassArm, on_delete=models.CASCADE, related_name="subjects")
    subject = models.ForeignKey(Subject, on_delete=models.PROTECT, related_name="classes")
    teacher = models.ForeignKey("people.Staff", on_delete=models.SET_NULL, null=True, blank=True, related_name="teaching")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["class_arm", "subject"], name="subject_once_per_arm")]

    def __str__(self) -> str:
        return f"{self.subject} in {self.class_arm}"
