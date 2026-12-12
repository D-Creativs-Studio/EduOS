"""
Starting, deciding and reminding. Each kind of record that goes through
approval registers a Handler, which says who may act on it and what happens
to the record when the chain finishes.
"""

from dataclasses import dataclass
from datetime import timedelta
from typing import Callable, NamedTuple

from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.db import transaction
from django.dispatch import Signal
from django.utils import timezone

from audit.log import record
from audit.models import AuditEvent
from schools.models import Role

from .models import Approval, ApprovalChain, ApprovalDecision

# For the workflow engine (PRD trigger approval.completed) and messaging.
approval_completed = Signal()  # sender=Approval, approval=...
approval_reminder_due = Signal()  # sender=Approval, approval=..., roles=[...], staff=[staff ids]

AREA = AuditEvent.Area.APPROVALS
ACTIONS = {a.value for a in ApprovalDecision.Action}


@dataclass
class Handler:
    # (approval) -> the record's department, for own_department steps.
    department_of: Callable | None = None
    on_approved: Callable | None = None   # (request, approval)
    on_rejected: Callable | None = None   # (request, approval, reason)
    on_sent_back: Callable | None = None  # (request, approval, reason)


HANDLERS: dict[str, Handler] = {}
DEFAULT_RULES = {"later_steps_can_act": True, "owner_can_act": True, "allow_self_approval": False}


class Act(NamedTuple):
    role: str | None      # the role they act in ("named" for a step given to them by name)
    why_not: str | None
    acting_for: bool      # acting for someone else's step


def register(kind: str, handler: Handler) -> None:
    HANDLERS[kind] = handler


def _name(user) -> str:
    return (user.get_full_name() or user.email) if user is not None and user.is_authenticated else "EduOS"


def pending_for(target) -> Approval | None:
    ct = ContentType.objects.get_for_model(type(target))
    return Approval.objects.filter(content_type=ct, object_id=target.pk, status=Approval.Status.PENDING).first()


def history_for(target):
    ct = ContentType.objects.get_for_model(type(target))
    return Approval.objects.filter(content_type=ct, object_id=target.pk).prefetch_related("decisions")


@transaction.atomic
def start(request, chain: ApprovalChain | None, target, title: str) -> Approval | None:
    """Send a record into a chain. Returns None when there is no chain (or
    it is switched off), which means the record needs no approval."""
    if chain is None or not chain.is_active or not chain.steps:
        return None
    school = target.school
    if pending_for(target) is not None:
        raise ValidationError("This is already waiting for approval.")
    now = timezone.now()
    user = getattr(request, "user", None)
    approval = Approval.objects.create(
        school=school, kind=chain.kind, chain=chain, content_type=ContentType.objects.get_for_model(type(target)),
        object_id=target.pk, title=title[:200], steps=chain.steps, rules=chain.rules, step=0, step_started_at=now,
        requested_at=now, requested_by=user if user is not None and user.is_authenticated else None,
        remind_after_days=chain.remind_after_days)
    record(request, "approval.started", f"Sent for approval: {approval.title} ({chain.name})", area=AREA,
           school=school, target=approval)
    return approval


def _staff(request, school):
    from people.models import Staff

    user = getattr(request, "user", None)
    if user is None or not user.is_authenticated:
        return None
    return Staff.objects.filter(school=school, user=user).first()


def acting_role(request, approval: Approval) -> Act:
    step = approval.current
    if step is None:
        return Act(None, "This is no longer waiting for approval.", False)
    from schools.roles import staff_roles

    roles = set(getattr(request, "roles", [])) & set(staff_roles(approval.school))  # switched-on roles only
    staff = _staff(request, approval.school)
    rules = {**DEFAULT_RULES, **(approval.rules or {})}

    def holds(s) -> bool:
        return (staff is not None and staff.pk == s["staff"]) if "staff" in s else s["role"] in roles

    later = [s for s in approval.steps[approval.step + 1:] if holds(s)]
    if holds(step):
        act = Act(step.get("role", "named"), None, False)
    elif rules["later_steps_can_act"] and later:
        # Someone further up the chain acts for an earlier step, e.g. the
        # principal when the only HOD is the teacher who sent it.
        act = Act(later[0].get("role", "named"), None, True)
    elif rules["owner_can_act"] and Role.PROPRIETOR in roles:
        act = Act(Role.PROPRIETOR, None, True)
    else:
        return Act(None, f"This step is for {step['label']}.", False)
    if not rules["allow_self_approval"] and approval.requested_by_id is not None \
            and approval.requested_by_id == request.user.pk:
        return Act(None, "You sent this for approval, so someone else has to approve it.", False)
    if step.get("own_department") and not act.acting_for:
        handler = HANDLERS.get(approval.kind)
        department = (handler.department_of(approval) if handler and handler.department_of else "") or ""
        if department.strip() and (staff is None or staff.department.strip().casefold() != department.strip().casefold()):
            return Act(None, f"This step is for the {department} department.", False)
    return act


@transaction.atomic
def decide(request, approval: Approval, action: str, reason: str = "", step: int | None = None) -> Approval:
    """approve, reject (with a reason) or send_back (with a reason)."""
    approval = Approval.objects.select_for_update().get(pk=approval.pk)
    if action not in ACTIONS:
        raise ValidationError("action is approve, reject or send_back.")
    if step is not None and step != approval.step:
        raise ValidationError("Someone has already acted on this step. Refresh to see where it is.")
    role, why, _ = acting_role(request, approval)
    if role is None:
        raise PermissionError(why)
    reason = (reason or "").strip()
    if action != ApprovalDecision.Action.APPROVE and not reason:
        raise ValidationError("Say why, so the person can put it right.")

    now = timezone.now()
    label = approval.current["label"]
    ApprovalDecision.objects.create(
        school=approval.school, approval=approval, step=approval.step, step_label=label, action=action,
        reason=reason[:2000], decided_by=request.user, decided_by_name=_name(request.user), decided_as=role,
        decided_at=now)
    handler = HANDLERS.get(approval.kind, Handler())

    if action == ApprovalDecision.Action.APPROVE and approval.step + 1 < len(approval.steps):
        approval.step += 1
        approval.step_started_at = now
        approval.reminded_at = None
        approval.save(update_fields=["step", "step_started_at", "reminded_at", "updated_at"])
        record(request, "approval.step_approved", f"{label} approved: {approval.title}", area=AREA, school=approval.school, target=approval)
        return approval

    approval.finished_at = now
    if action == ApprovalDecision.Action.APPROVE:
        approval.status = Approval.Status.APPROVED
    elif action == ApprovalDecision.Action.REJECT:
        approval.status = Approval.Status.REJECTED
    else:
        approval.status = Approval.Status.SENT_BACK
    approval.save(update_fields=["status", "finished_at", "updated_at"])
    record(request, f"approval.{approval.status}", f"{label} {approval.get_status_display().lower()}: {approval.title}"
           + (f" ({reason})" if reason else ""), area=AREA, school=approval.school, target=approval)

    if approval.status == Approval.Status.APPROVED:
        if handler.on_approved:
            handler.on_approved(request, approval)
        transaction.on_commit(lambda: approval_completed.send(sender=Approval, approval=approval))
    elif approval.status == Approval.Status.REJECTED and handler.on_rejected:
        handler.on_rejected(request, approval, reason)
    elif approval.status == Approval.Status.SENT_BACK and handler.on_sent_back:
        handler.on_sent_back(request, approval, reason)
    return approval


def cancel(request, approval: Approval, reason: str) -> None:
    """Withdraw a waiting request, e.g. the principal reopened the record."""
    if approval.status != Approval.Status.PENDING:
        return
    Approval.objects.filter(pk=approval.pk).update(status=Approval.Status.CANCELLED, finished_at=timezone.now())
    record(request, "approval.cancelled", f"Withdrawn: {approval.title} ({reason})", area=AREA,
           school=approval.school, target=approval)


def send_reminders(now=None) -> int:
    """PRD APR-03. Every step that has waited its school's number of days
    gets a reminder, then again after the same number of days. Messaging
    listens to approval_reminder_due and sends them."""
    now = now or timezone.now()
    sent = 0
    for approval in Approval.objects.filter(status=Approval.Status.PENDING, remind_after_days__gt=0):
        wait = timedelta(days=approval.remind_after_days)
        if now - approval.step_started_at < wait:
            continue
        if approval.reminded_at is not None and now - approval.reminded_at < wait:
            continue
        Approval.objects.filter(pk=approval.pk).update(reminded_at=now, reminders=approval.reminders + 1)
        approval.reminded_at, approval.reminders = now, approval.reminders + 1
        step = approval.current
        approval_reminder_due.send(sender=Approval, approval=approval, roles=[step["role"]] if "role" in step else [],
                                   staff=[step["staff"]] if "staff" in step else [])
        sent += 1
    return sent
