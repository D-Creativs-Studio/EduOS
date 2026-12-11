"""
The people in a school: staff, students and their parents or guardians, and
which class each student is in for each session.
"""

from django.conf import settings
from django.db import models
from django.db.models import Q

from schools.models import TenantModel


class Gender(models.TextChoices):
    FEMALE = "female", "Female"
    MALE = "male", "Male"


class Staff(TenantModel):
    class JobRole(models.TextChoices):
        PROPRIETOR = "proprietor", "Proprietor"
        PRINCIPAL = "principal", "Principal"
        VICE_PRINCIPAL = "vice_principal", "Vice principal"
        HOD = "hod", "Head of department"
        TEACHER = "teacher", "Teacher"
        BURSAR = "bursar", "Bursar"
        ADMIN_OFFICER = "admin_officer", "Admin officer"

    class Employment(models.TextChoices):
        FULL_TIME = "full_time", "Full time"
        PART_TIME = "part_time", "Part time"
        CONTRACT = "contract", "Contract"
        CORPER = "corper", "NYSC corps member"

    class Status(models.TextChoices):
        INVITED = "invited", "Invited"  # registered, login details sent, not signed in yet
        ACTIVE = "active", "Active"
        ON_LEAVE = "on_leave", "On leave"
        LEFT = "left", "Left the school"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="staff_records"
    )
    staff_id = models.CharField(max_length=20, unique=True, editable=False, help_text="e.g. AES-STF-002")

    title = models.CharField(max_length=20, blank=True)
    first_name = models.CharField(max_length=80)
    middle_name = models.CharField(max_length=80, blank=True)
    surname = models.CharField(max_length=80)
    gender = models.CharField(max_length=6, choices=Gender.choices, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)
    state_of_origin = models.CharField(max_length=50, blank=True)
    lga = models.CharField("LGA", max_length=80, blank=True)

    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    alt_phone = models.CharField(max_length=20, blank=True)
    address = models.CharField(max_length=255, blank=True)

    job_role = models.CharField(max_length=20, choices=JobRole.choices, default=JobRole.TEACHER)
    department = models.CharField(max_length=80, blank=True)
    employment = models.CharField(max_length=12, choices=Employment.choices, default=Employment.FULL_TIME)
    start_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.INVITED)

    qualification = models.CharField(max_length=40, blank=True)
    course = models.CharField(max_length=120, blank=True)
    institution = models.CharField(max_length=160, blank=True)
    graduation_year = models.PositiveSmallIntegerField(null=True, blank=True)
    trcn_number = models.CharField("TRCN number", max_length=40, blank=True)

    next_of_kin_name = models.CharField(max_length=160, blank=True)
    next_of_kin_relationship = models.CharField(max_length=40, blank=True)
    next_of_kin_phone = models.CharField(max_length=20, blank=True)

    # Salary account: only the bursar and proprietor should ever see these.
    bank_name = models.CharField(max_length=80, blank=True)
    account_number = models.CharField(max_length=10, blank=True)
    account_name = models.CharField(max_length=160, blank=True)

    class Meta:
        ordering = ["surname", "first_name"]
        verbose_name_plural = "staff"

    def __str__(self) -> str:
        return self.full_name

    @property
    def full_name(self) -> str:
        return " ".join(p for p in (self.title, self.first_name, self.surname) if p)

    def save(self, *args, **kwargs):
        if not self.staff_id:
            self.staff_id = self.school.make_id("staff")
        super().save(*args, **kwargs)


class Student(TenantModel):
    class Status(models.TextChoices):
        ACTIVE = "active", "Active"
        GRADUATED = "graduated", "Graduated"
        WITHDRAWN = "withdrawn", "Withdrawn"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="student_records"
    )
    admission_number = models.CharField(
        max_length=30, blank=True, help_text="Leave blank to number automatically, e.g. AES-STU-0042."
    )
    first_name = models.CharField(max_length=80)
    middle_name = models.CharField(max_length=80, blank=True)
    surname = models.CharField(max_length=80)
    gender = models.CharField(max_length=6, choices=Gender.choices, blank=True)
    date_of_birth = models.DateField(null=True, blank=True)
    state_of_origin = models.CharField(max_length=50, blank=True)
    nlin = models.CharField("NLIN", max_length=20, blank=True, db_index=True,
                            help_text="National Learner Identification Number.")
    admitted_on = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.ACTIVE)

    class Meta:
        ordering = ["surname", "first_name"]
        constraints = [
            models.UniqueConstraint(fields=["school", "admission_number"], name="unique_admission_number"),
        ]

    def __str__(self) -> str:
        return self.full_name

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.surname}"

    def save(self, *args, **kwargs):
        if not self.admission_number:
            self.admission_number = self.school.make_id("student")
        super().save(*args, **kwargs)


class Guardian(TenantModel):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="guardian_records"
    )
    parent_id = models.CharField(max_length=20, unique=True, editable=False, help_text="e.g. AES-PAR-0007")
    title = models.CharField(max_length=20, blank=True)
    full_name = models.CharField(max_length=160)
    phone = models.CharField(max_length=20, blank=True, help_text="Messages go here; parents without one are flagged.")
    email = models.EmailField(blank=True)
    address = models.CharField(max_length=255, blank=True)
    occupation = models.CharField(max_length=80, blank=True)

    class Meta:
        ordering = ["full_name"]

    def __str__(self) -> str:
        return " ".join(p for p in (self.title, self.full_name) if p)

    def save(self, *args, **kwargs):
        if not self.parent_id:
            self.parent_id = self.school.make_id("guardian")
        super().save(*args, **kwargs)


class StudentGuardian(TenantModel):
    """Links a student to a parent or guardian, and records that parent's
    consent to the school keeping the child's data (PRD NFR-04, NDPA)."""

    class Relationship(models.TextChoices):
        MOTHER = "mother", "Mother"
        FATHER = "father", "Father"
        GUARDIAN = "guardian", "Guardian"
        SPONSOR = "sponsor", "Sponsor"
        OTHER = "other", "Other"

    class ConsentMethod(models.TextChoices):
        IN_APP = "in_app", "In the app"
        PAPER = "paper", "Signed form"
        SMS = "sms", "SMS reply"

    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="guardian_links")
    guardian = models.ForeignKey(Guardian, on_delete=models.CASCADE, related_name="student_links")
    relationship = models.CharField(max_length=10, choices=Relationship.choices)
    is_primary = models.BooleanField(default=False, help_text="First contact for fees and messages.")
    pays_fees = models.BooleanField(default=True)

    consent_given_at = models.DateTimeField(null=True, blank=True)
    consent_method = models.CharField(max_length=8, choices=ConsentMethod.choices, blank=True)
    consent_version = models.CharField(max_length=20, blank=True, help_text="Which privacy notice they agreed to.")
    consent_withdrawn_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["student", "guardian"], name="guardian_once_per_student"),
            models.UniqueConstraint(fields=["student"], condition=Q(is_primary=True), name="one_primary_guardian"),
        ]

    def __str__(self) -> str:
        return f"{self.guardian} ({self.get_relationship_display()} of {self.student})"

    @property
    def has_consent(self) -> bool:
        return self.consent_given_at is not None and self.consent_withdrawn_at is None


class Enrolment(TenantModel):
    """Which class a student is in for a session. A new session gets a new
    row, so past classes stay on record."""

    student = models.ForeignKey(Student, on_delete=models.CASCADE, related_name="enrolments")
    session = models.ForeignKey("academics.AcademicSession", on_delete=models.PROTECT, related_name="enrolments")
    class_arm = models.ForeignKey("academics.ClassArm", on_delete=models.PROTECT, related_name="enrolments")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["student", "session"], name="one_class_per_session")]

    def __str__(self) -> str:
        return f"{self.student} in {self.class_arm}, {self.session}"
