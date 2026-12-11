"""
Schools and tenancy. Every school's data carries a school_id (TenantModel),
and queries go through TenantModel.objects.for_school(...), so one school can
never read another's records (PRD NFR-01).
"""

from django.conf import settings
from django.db import models


class School(models.Model):
    name = models.CharField(max_length=200)
    slug = models.SlugField(unique=True, help_text="Short name used in links, e.g. 'greenfield-academy'.")
    brand_colour = models.CharField(max_length=7, default="#14523a")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self) -> str:
        return self.name


class Role(models.TextChoices):
    PROPRIETOR = "proprietor", "Proprietor"
    AUTOMATION_ADMIN = "automation_admin", "Automation Admin"
    BURSAR = "bursar", "Bursar"
    PRINCIPAL = "principal", "Principal"
    HOD = "hod", "Head of department"
    TEACHER = "teacher", "Teacher"
    PARENT = "parent", "Parent"
    STUDENT = "student", "Student"
    FORMER_STUDENT = "former_student", "Former student"


class Membership(models.Model):
    """A person's place in one school. One person can hold several roles."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships")
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="memberships")
    roles = models.JSONField(default=list, help_text="Role values, e.g. ['bursar', 'teacher'].")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "school"], name="one_membership_per_school")]

    def __str__(self) -> str:
        return f"{self.user} at {self.school}"


class TenantQuerySet(models.QuerySet):
    def for_school(self, school: School | None):
        # No school means no rows, never everyone's rows.
        return self.filter(school=school) if school is not None else self.none()


class TenantModel(models.Model):
    """Base for every table that belongs to a school."""

    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="+")

    objects = TenantQuerySet.as_manager()

    class Meta:
        abstract = True
