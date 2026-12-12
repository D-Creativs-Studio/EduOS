"""
Approval chains (PRD APR-01 to APR-04). Each school makes its own: as many
chains as it likes, each step a role or a named person, and its own rules.

  ApprovalChain     a school's chain for one kind of record, e.g. "Result
                    approval": head of department, then principal
  Approval          one record going through its chain. It keeps a copy of
                    the steps it started with, so changing the chain later
                    doesn't move requests already on their way
  ApprovalDecision  who acted on a step, what they did and when. Never
                    changed or deleted
"""

from django.conf import settings
from django.contrib.contenttypes.fields import GenericForeignKey
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from schools.models import Role, TenantModel


class Kind(models.TextChoices):
    RESULTS = "results", "Results"


# What a new school starts with. It can change or replace all of it.
STARTER_CHAINS = [
    {"kind": Kind.RESULTS, "name": "Result approval",
     "steps": [{"role": Role.HOD, "label": "Head of department", "own_department": True},
               {"role": Role.PRINCIPAL, "label": "Principal"}]},
]


def check_steps(school, steps) -> list[dict]:
    """Each step is {"role": <any of the school's staff roles>} or
    {"staff": <staff id>}, with an optional label. A role step can be
    own_department: only someone in the record's department acts on it
    (e.g. the head of the subject's department)."""
    from people.models import Staff
    from schools.roles import staff_roles

    roles = staff_roles(school)

    if not isinstance(steps, list) or not 1 <= len(steps) <= 8:
        raise ValidationError("A chain has 1 to 8 steps.")
    clean = []
    for step in steps:
        if not isinstance(step, dict) or ("role" in step) == ("staff" in step):
            raise ValidationError('Each step is {"role": ...} or {"staff": <staff id>}.')
        if "role" in step:
            if step["role"] not in roles:
                raise ValidationError(f"A step's role is one of the school's staff roles: {', '.join(sorted(roles))}.")
            label = str(step.get("label") or roles[step["role"]].name)[:60]
            clean.append({"role": step["role"], "label": label, "own_department": bool(step.get("own_department"))})
        else:
            person = (Staff.objects.filter(school=school, pk=step["staff"] if isinstance(step["staff"], int) else None)
                      .exclude(status=Staff.Status.LEFT).first())
            if person is None:
                raise ValidationError("A step's staff member isn't on this school's staff.")
            clean.append({"staff": person.pk, "label": str(step.get("label") or person.full_name)[:60]})
    keys = [s.get("role") or f"staff:{s['staff']}" for s in clean]
    if len(keys) != len(set(keys)):
        raise ValidationError("The same role or person can only be one step in a chain.")
    return clean


class ApprovalChain(TenantModel):
    name = models.CharField(max_length=80)
    kind = models.CharField(max_length=20, choices=Kind.choices, help_text="What this chain approves.")
    steps = models.JSONField(default=list, help_text='In order, e.g. [{"role": "hod"}, {"staff": 12, "label": "Bursar"}].')
    remind_after_days = models.PositiveSmallIntegerField(
        default=2, help_text="Remind the approvers when a step has waited this many days. 0: no reminders.")
    # The school's own rules for this chain.
    later_steps_can_act = models.BooleanField(
        default=True, help_text="Someone further up the chain may approve an earlier step for them.")
    owner_can_act = models.BooleanField(default=True, help_text="The proprietor may act on any step.")
    allow_self_approval = models.BooleanField(
        default=False, help_text="The person who sent something for approval may also approve it.")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["kind", "name"]
        constraints = [models.UniqueConstraint(fields=["school", "name"], name="unique_chain_name")]

    def __str__(self) -> str:
        return self.name

    def save(self, *args, **kwargs):
        self.steps = check_steps(self.school, self.steps)
        super().save(*args, **kwargs)

    @property
    def rules(self) -> dict:
        return {"later_steps_can_act": self.later_steps_can_act, "owner_can_act": self.owner_can_act,
                "allow_self_approval": self.allow_self_approval}


def set_up_defaults(school) -> None:
    """A new school's starter chains, and results set to use the first one."""
    from schools.models import SchoolConfig

    config = SchoolConfig.for_school(school)
    for starter in STARTER_CHAINS:
        chain, _ = ApprovalChain.objects.get_or_create(school=school, name=starter["name"],
                                                       defaults={"kind": starter["kind"], "steps": starter["steps"]})
        if starter["kind"] == Kind.RESULTS and config.results_chain_id is None:
            config.results_chain = chain
            config.save(update_fields=["results_chain"])


class Approval(TenantModel):
    class Status(models.TextChoices):
        PENDING = "pending", "Waiting"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        SENT_BACK = "sent_back", "Sent back"
        CANCELLED = "cancelled", "Cancelled"

    kind = models.CharField(max_length=20, choices=Kind.choices)
    chain = models.ForeignKey(ApprovalChain, on_delete=models.SET_NULL, null=True, blank=True, related_name="approvals")
    content_type = models.ForeignKey(ContentType, on_delete=models.PROTECT, related_name="+")
    object_id = models.PositiveBigIntegerField()
    target = GenericForeignKey("content_type", "object_id")
    title = models.CharField(max_length=200)

    # Copies of the chain's steps and rules when this started.
    steps = models.JSONField(default=list)
    rules = models.JSONField(default=dict)
    step = models.PositiveSmallIntegerField(default=0, help_text="Which step is waiting, counting from 0.")
    step_started_at = models.DateTimeField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)

    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
                                     related_name="+")
    requested_at = models.DateTimeField()
    finished_at = models.DateTimeField(null=True, blank=True)
    remind_after_days = models.PositiveSmallIntegerField(default=2)
    reminded_at = models.DateTimeField(null=True, blank=True)
    reminders = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["requested_at"]
        indexes = [models.Index(fields=["school", "status"]), models.Index(fields=["content_type", "object_id"])]
        constraints = [
            # A record can only be on its way through one chain at a time.
            models.UniqueConstraint(fields=["content_type", "object_id"], condition=Q(status="pending"),
                                    name="one_pending_approval_per_record"),
        ]

    def __str__(self) -> str:
        return self.title

    @property
    def current(self) -> dict | None:
        return self.steps[self.step] if self.status == self.Status.PENDING and self.step < len(self.steps) else None


class ApprovalDecision(TenantModel):
    class Action(models.TextChoices):
        APPROVE = "approve", "Approved"
        REJECT = "reject", "Rejected"
        SEND_BACK = "send_back", "Sent back for correction"

    approval = models.ForeignKey(Approval, on_delete=models.CASCADE, related_name="decisions")
    step = models.PositiveSmallIntegerField()
    step_label = models.CharField(max_length=60)
    action = models.CharField(max_length=9, choices=Action.choices)
    reason = models.TextField(blank=True)
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    # Kept as written at the time, like the audit log.
    decided_by_name = models.CharField(max_length=160)
    decided_as = models.CharField(max_length=20, help_text="The role they acted in, or \"named\" for a named person.")
    decided_at = models.DateTimeField()

    class Meta:
        ordering = ["decided_at", "pk"]

    def __str__(self) -> str:
        return f"{self.step_label}: {self.get_action_display()} by {self.decided_by_name}"

    def save(self, *args, **kwargs):
        if self.pk is not None:
            raise ValidationError("A decision can't be changed.")
        super().save(*args, **kwargs)
