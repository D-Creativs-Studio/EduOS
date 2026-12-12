"""
The audit log: who did what, when, and what it was before and after
(PRD audit log). Entries are written once and never changed or deleted.
"""

from django.conf import settings
from django.db import models


class AuditQuerySet(models.QuerySet):
    def update(self, **kwargs):
        raise PermissionError("Audit entries can't be changed.")

    def delete(self):
        raise PermissionError("Audit entries can't be deleted.")

    def for_school(self, school):
        return self.filter(school=school) if school is not None else self.none()


class AuditEvent(models.Model):
    class Area(models.TextChoices):
        MONEY = "Money"
        RESULTS = "Results"
        PEOPLE = "People"
        SETTINGS = "Settings"
        ATTENDANCE = "Attendance"
        SECURITY = "Security"
        APPROVALS = "Approvals"

    # Sign-in events may have no school or no person (a failed attempt).
    school = models.ForeignKey("schools.School", on_delete=models.PROTECT, null=True, blank=True, related_name="+")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    # Kept as written at the time, so renaming someone doesn't rewrite history.
    actor_name = models.CharField(max_length=160, blank=True)
    actor_role = models.CharField(max_length=80, blank=True)

    area = models.CharField(max_length=12, choices=Area.choices)
    action = models.CharField(max_length=60, help_text="e.g. auth.sign_in, staff.access_given")
    summary = models.CharField(max_length=300)
    target_type = models.CharField(max_length=40, blank=True)
    target_id = models.CharField(max_length=40, blank=True)
    before = models.TextField(blank=True)
    after = models.TextField(blank=True)

    ip_address = models.GenericIPAddressField(null=True, blank=True)
    user_agent = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    objects = AuditQuerySet.as_manager()

    class Meta:
        ordering = ["-created_at", "-pk"]
        indexes = [models.Index(fields=["school", "-created_at"])]

    def __str__(self) -> str:
        return self.summary

    @property
    def display_id(self) -> str:
        code = self.school.id_code if self.school_id else "EDU"
        return f"{code}-LOG-{self.pk:05d}"

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise PermissionError("Audit entries can't be changed.")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionError("Audit entries can't be deleted.")
