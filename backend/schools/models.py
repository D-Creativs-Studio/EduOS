"""
Schools and tenancy (PRD NFR-01). Every table that belongs to a school
extends TenantModel: it carries a school, queries go through
.for_school(...), and a record can never point at another school's record.
"""

import datetime

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.db.models import F

from .ids import is_school_id, make_school_id, school_code
from .naming import first_free, id_code_problem, subdomain_problem, suggest_id_code, suggest_subdomain


class School(models.Model):
    class Kind(models.TextChoices):
        NURSERY_PRIMARY = "nursery_primary", "Nursery and primary"
        SECONDARY = "secondary", "Secondary"
        NURSERY_TO_SECONDARY = "nursery_to_secondary", "Nursery to secondary"

    school_id = models.CharField(max_length=10, unique=True, editable=False, help_text="e.g. EDU-7K3Q9P. Never changes.")
    name = models.CharField(max_length=200)
    subdomain = models.CharField(
        max_length=30, unique=True, blank=True,
        help_text="The school's web address: academia → academia.eduos.com. Suggested from the name if left blank.",
    )
    id_code = models.CharField(
        max_length=5, unique=True, blank=True,
        help_text="Starts every staff, student and parent ID, e.g. AES → AES-STF-002. "
        "Suggested from the name if left blank; fixed once the first ID is given out.",
    )
    kind = models.CharField(max_length=24, choices=Kind.choices, blank=True)
    motto = models.CharField(max_length=200, blank=True)
    brand_colour = models.CharField(max_length=7, default="#14523a")
    street = models.CharField(max_length=255, blank=True)
    city = models.CharField(max_length=100, blank=True)
    state = models.CharField(max_length=50, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    registration_number = models.CharField(max_length=100, blank=True, help_text="State registration number.")
    paystack_subaccount = models.CharField(
        max_length=40, blank=True,
        help_text="Paystack subaccount code (ACCT_...). Online fee payments go to the school's bank account "
        "through it. Set by EduOS once the school's bank details are checked.",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    # Running numbers for staff and student IDs; see next_number().
    last_staff_number = models.PositiveIntegerField(default=0, editable=False)
    last_student_number = models.PositiveIntegerField(default=0, editable=False)
    last_guardian_number = models.PositiveIntegerField(default=0, editable=False)
    last_invoice_number = models.PositiveIntegerField(default=0, editable=False)
    last_receipt_number = models.PositiveIntegerField(default=0, editable=False)

    def __str__(self) -> str:
        return self.name

    @property
    def code(self) -> str:
        """The six characters inside the School ID (EDU-7K3Q9P -> 7K3Q9P)."""
        return school_code(self.school_id)

    @property
    def web_address(self) -> str:
        return f"https://{self.subdomain}.{settings.EDUOS_ROOT_DOMAIN}"

    @property
    def has_issued_ids(self) -> bool:
        return bool(self.last_staff_number or self.last_student_number or self.last_guardian_number)

    def make_id(self, kind: str) -> str:
        """The next ID: AES-STF-002, AES-STU-0042, AES-PAR-0007, AES-INV-00042, AES-RCT-00042."""
        part, width = {"staff": ("STF", 3), "student": ("STU", 4), "guardian": ("PAR", 4),
                       "invoice": ("INV", 5), "receipt": ("RCT", 5)}[kind]
        return f"{self.id_code}-{part}-{self.next_number(kind):0{width}d}"

    def _fill_in_names(self):
        others = School.objects.exclude(pk=self.pk)
        if not self.subdomain:
            self.subdomain = first_free(
                suggest_subdomain(self.name),
                lambda v: bool(subdomain_problem(v)) or others.filter(subdomain=v).exists(),
                30, "-",
            )
        if not self.id_code:
            self.id_code = first_free(
                suggest_id_code(self.name),
                lambda v: bool(id_code_problem(v)) or others.filter(id_code=v).exists(),
                5,
            )
        self.subdomain = self.subdomain.lower()
        self.id_code = self.id_code.upper()
        if problem := subdomain_problem(self.subdomain):
            raise ValidationError({"subdomain": problem})
        if problem := id_code_problem(self.id_code):
            raise ValidationError({"id_code": problem})
        if others.filter(subdomain=self.subdomain).exists():
            raise ValidationError({"subdomain": "Another school already uses that address."})
        if others.filter(id_code=self.id_code).exists():
            raise ValidationError({"id_code": "Another school already uses that code."})
        if self.pk:
            before = School.objects.filter(pk=self.pk).values("id_code", "last_staff_number",
                                                             "last_student_number", "last_guardian_number").first()
            if before and before["id_code"] != self.id_code and any(
                before[k] for k in ("last_staff_number", "last_student_number", "last_guardian_number")
            ):
                raise ValidationError({"id_code": "This code is already on staff, student or parent IDs, so it can't change."})

    def save(self, *args, **kwargs):
        self._fill_in_names()
        if not self.school_id:
            while True:
                candidate = make_school_id()
                if not School.objects.filter(school_id=candidate).exists():
                    self.school_id = candidate
                    break
        if not is_school_id(self.school_id):
            raise ValidationError({"school_id": "Not a valid School ID."})
        super().save(*args, **kwargs)

    def next_number(self, kind: str) -> int:
        """The next staff or student number. Safe with several app servers:
        the database adds one in a single statement and locks the row."""
        field = {"staff": "last_staff_number", "student": "last_student_number",
                 "guardian": "last_guardian_number", "invoice": "last_invoice_number",
                 "receipt": "last_receipt_number"}[kind]
        with transaction.atomic():
            School.objects.filter(pk=self.pk).update(**{field: F(field) + 1})
            value = School.objects.select_for_update().values_list(field, flat=True).get(pk=self.pk)
        setattr(self, field, value)
        return value


class Role(models.TextChoices):
    PROPRIETOR = "proprietor", "Proprietor"
    AUTOMATION_ADMIN = "automation_admin", "Automation Admin"
    BURSAR = "bursar", "Bursar"
    ADMIN_OFFICER = "admin_officer", "Admin officer"
    PRINCIPAL = "principal", "Principal"
    HOD = "hod", "Head of department"
    TEACHER = "teacher", "Teacher"
    PARENT = "parent", "Parent"
    STUDENT = "student", "Student"
    FORMER_STUDENT = "former_student", "Former student"


# PRD NFR-02: these roles must use two-step verification.
SENIOR_ROLES = {Role.PROPRIETOR, Role.AUTOMATION_ADMIN, Role.BURSAR, Role.PRINCIPAL}


class SchoolRole(models.Model):
    """A school's own take on a role. A built-in role with no row here is
    on, with its usual name and capabilities. A row can switch it off,
    rename it or change what it can do; a row with builtin=False is a role
    the school made itself (always a staff role)."""

    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="roles")
    key = models.SlugField(max_length=40, help_text="Built-in roles keep their key, e.g. hod; made roles get one from their name.")
    name = models.CharField(max_length=60)
    builtin = models.BooleanField(default=False, editable=False)
    capabilities = models.JSONField(null=True, blank=True,
                                    help_text="Blank on a built-in role: its usual capabilities.")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["school", "key"], name="unique_role_key"),
                       models.UniqueConstraint(fields=["school", "name"], name="unique_role_name")]

    def __str__(self) -> str:
        return f"{self.name} ({self.school})"

    def clean(self):
        from .capabilities import CAPABILITIES, FAMILY_CAPABILITIES

        builtin = self.key in Role.values
        if builtin != self.builtin:
            raise ValidationError({"key": "That name is taken by a built-in role." if builtin else "Unknown built-in role."})
        if self.key == Role.PROPRIETOR and (not self.is_active or self.capabilities is not None):
            raise ValidationError("The proprietor role can be renamed, but not switched off or changed, "
                                  "so the school can't lock itself out.")
        if self.capabilities is not None:
            if self.key in (Role.PARENT, Role.STUDENT, Role.FORMER_STUDENT):
                raise ValidationError("Parent and student roles can be renamed or switched off, not changed.")
            if not isinstance(self.capabilities, list) or not all(isinstance(c, str) for c in self.capabilities):
                raise ValidationError({"capabilities": "A list of capabilities."})
            unknown = set(self.capabilities) - set(CAPABILITIES)
            if unknown:
                raise ValidationError({"capabilities": f"Unknown: {', '.join(sorted(unknown))}."})
            if set(self.capabilities) & FAMILY_CAPABILITIES:
                raise ValidationError({"capabilities": "Those are for parents and students only."})
            self.capabilities = sorted(set(self.capabilities))
        if not self.name.strip():
            raise ValidationError({"name": "Give the role a name."})

    def save(self, *args, **kwargs):
        self.clean()
        super().save(*args, **kwargs)


class Membership(models.Model):
    """A person's place in one school. One person can hold several roles,
    and a parent with children in two schools has two memberships."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships")
    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="memberships")
    roles = models.JSONField(default=list, help_text="Role values, e.g. ['bursar', 'teacher'].")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "school"], name="one_membership_per_school")]

    def __str__(self) -> str:
        return f"{self.user} at {self.school}"

    def clean(self):
        from .roles import roles_for

        valid = set(roles_for(self.school))
        if not isinstance(self.roles, list) or not self.roles or not set(self.roles) <= valid:
            raise ValidationError({"roles": f"Give one or more of: {', '.join(sorted(valid))}."})

    def save(self, *args, **kwargs):
        self.clean()
        self.roles = sorted(set(self.roles))
        super().save(*args, **kwargs)

    @property
    def needs_two_step(self) -> bool:
        from .roles import needs_two_step

        return needs_two_step(self.school, self.roles)


class TenantQuerySet(models.QuerySet):
    def for_school(self, school: School | None):
        # No school means no rows, never everyone's rows.
        return self.filter(school=school) if school is not None else self.none()


class TenantModel(models.Model):
    """Base for every table that belongs to a school."""

    school = models.ForeignKey(School, on_delete=models.CASCADE, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = TenantQuerySet.as_manager()

    class Meta:
        abstract = True

    def check_same_school(self):
        """Refuse links to another school's records (e.g. a student of school
        A placed in a class of school B)."""
        for field in self._meta.concrete_fields:
            if not field.is_relation or field.name == "school":
                continue
            if not issubclass(field.related_model, TenantModel):
                continue
            related_id = getattr(self, field.attname)
            if related_id is None:
                continue
            other_school = field.related_model._base_manager.filter(pk=related_id).values_list("school_id", flat=True).first()
            if other_school is not None and other_school != self.school_id:
                raise ValidationError({field.name: "That belongs to another school."})

    def save(self, *args, **kwargs):
        self.check_same_school()
        super().save(*args, **kwargs)


DEFAULT_AFFECTIVE = ["Punctuality", "Neatness", "Politeness", "Attentiveness in class", "Relationship with others"]
DEFAULT_PSYCHOMOTOR = ["Handwriting", "Sports and games", "Drawing and painting", "Musical skills"]


class SchoolConfig(models.Model):
    """A school's own settings (PRD: school_config), never in code."""

    school = models.OneToOneField(School, on_delete=models.CASCADE, related_name="config")
    register_late_after = models.TimeField(default=datetime.time(9, 0),
                                           help_text="A register submitted after this counts as late.")
    messages_from = models.TimeField(default=datetime.time(7, 0), help_text="Parents get messages only after this...")
    messages_until = models.TimeField(default=datetime.time(20, 0), help_text="...and before this (West Africa Time).")
    affective_traits = models.JSONField(default=list, blank=True, help_text="Behaviour ratings on report cards.")
    psychomotor_traits = models.JSONField(default=list, blank=True, help_text="Skills ratings on report cards.")
    # PRD FEE-06: off until the school turns it on.
    lock_results_for_fees = models.BooleanField(
        default=False, help_text="Parents and students can't see results while the student owes fees.")
    lock_results_min_owed = models.PositiveBigIntegerField(
        default=0, help_text="In kobo. Results are held only when more than this is owed (0: any amount).")
    # Which approval chain submitted scores go through. Blank: none, the
    # principal approves by publishing.
    results_chain = models.ForeignKey("approvals.ApprovalChain", on_delete=models.SET_NULL, null=True, blank=True,
                                      related_name="+")
    publish_results_when_approved = models.BooleanField(
        default=False, help_text="Release each subject to parents as soon as its last approval is given.")

    def __str__(self) -> str:
        return f"Settings for {self.school}"

    @classmethod
    def for_school(cls, school: School) -> "SchoolConfig":
        config, _ = cls.objects.get_or_create(
            school=school, defaults={"affective_traits": DEFAULT_AFFECTIVE, "psychomotor_traits": DEFAULT_PSYCHOMOTOR})
        return config
