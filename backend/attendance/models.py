"""
Daily registers (PRD CORE-04). One register per class arm per day; each
student enrolled in that arm gets a mark. Submitting again the same day
updates the marks (and the audit log says what changed).
"""

from django.conf import settings
from django.db import models

from schools.models import TenantModel


class Register(TenantModel):
    class_arm = models.ForeignKey("academics.ClassArm", on_delete=models.CASCADE, related_name="registers")
    term = models.ForeignKey("academics.Term", on_delete=models.PROTECT, related_name="registers")
    date = models.DateField()
    taken_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    submitted_at = models.DateTimeField()
    is_late = models.BooleanField(default=False, help_text="Submitted after the school's cut-off time.")

    class Meta:
        ordering = ["-date", "class_arm"]
        constraints = [models.UniqueConstraint(fields=["class_arm", "date"], name="one_register_per_day")]

    def __str__(self) -> str:
        return f"{self.class_arm} register, {self.date}"


class Mark(TenantModel):
    class Status(models.TextChoices):
        PRESENT = "present", "Present"
        LATE = "late", "Late"            # came, but late; counts as present
        ABSENT = "absent", "Absent"
        EXCUSED = "excused", "Excused"   # absent with permission; not counted against them

    register = models.ForeignKey(Register, on_delete=models.CASCADE, related_name="marks")
    student = models.ForeignKey("people.Student", on_delete=models.CASCADE, related_name="attendance_marks")
    status = models.CharField(max_length=7, choices=Status.choices, default=Status.PRESENT)
    note = models.CharField(max_length=160, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["register", "student"], name="one_mark_per_student")]

    def __str__(self) -> str:
        return f"{self.student}: {self.status}"

    @property
    def attended(self) -> bool:
        return self.status in (self.Status.PRESENT, self.Status.LATE)
