from django.core.exceptions import ValidationError
from django.db.models import ProtectedError
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from audit.log import record
from audit.models import AuditEvent
from schools.permissions import Blocked, can, school_permission

from . import services
from .models import Approval, ApprovalChain, Kind

AREA = AuditEvent.Area.APPROVALS


def approval_json(a: Approval, request=None) -> dict:
    out = {
        "id": a.pk, "kind": a.kind, "chain": a.chain_id, "title": a.title, "status": a.status,
        "status_label": a.get_status_display(),
        "steps": [{**s, "state": ("done" if i < a.step or a.status == Approval.Status.APPROVED else
                                  "waiting" if i == a.step and a.status == Approval.Status.PENDING else
                                  "stopped" if i == a.step else "to_come")}
                  for i, s in enumerate(a.steps)],
        "step": a.step, "waiting_since": a.step_started_at if a.status == Approval.Status.PENDING else None,
        "requested_at": a.requested_at, "finished_at": a.finished_at, "reminders": a.reminders,
        "record": {"type": a.content_type.model, "id": a.object_id},
        "decisions": [{"step": d.step, "step_label": d.step_label, "action": d.action,
                       "action_label": d.get_action_display(), "reason": d.reason, "by": d.decided_by_name,
                       "as": d.decided_as, "at": d.decided_at} for d in a.decisions.all()],
    }
    if request is not None:
        act = services.acting_role(request, a)
        out["can_act"], out["why_not"], out["acting_for"] = act.role is not None, act.why_not, act.acting_for
    return out


def _feature(request):
    """Approval chains come with some packages; anyone on the staff side can
    act on a step given to them or their role."""
    from plans.access import has_feature, plans_with

    if not has_feature(request.school, "approvals"):
        names = plans_with("approvals")
        raise Blocked("upgrade_required", "Approval chains aren't in your package."
                      + (f" They come with {', '.join(names)}." if names else ""))


def _visible(request, a: Approval, act=None) -> bool:
    if can(request, "approvals.view_all") or a.requested_by_id == request.user.pk:
        return True
    act = act or services.acting_role(request, a)
    return act.role is not None or a.decisions.filter(decided_by=request.user).exists()


@api_view(["GET"])
@permission_classes([school_permission("school.view")])
def inbox(request):
    """?status=pending (default) | approved | rejected | sent_back | cancelled | all
    [&kind=results][&mine=true: only steps given to you or your role].
    Without approvals.view_all, only requests they sent, can act on or acted on."""
    _feature(request)
    rows = Approval.objects.filter(school=request.school).select_related("content_type").prefetch_related("decisions")
    status = request.query_params.get("status", "pending")
    if status != "all":
        rows = rows.filter(status=status)
    if request.query_params.get("kind"):
        rows = rows.filter(kind=request.query_params["kind"])
    out = [approval_json(a, request) for a in rows.order_by("-requested_at")[:500] if _visible(request, a)]
    if request.query_params.get("mine") == "true":
        out = [a for a in out if a["can_act"] and not a["acting_for"]]
    return Response({"approvals": out})


@api_view(["GET"])
@permission_classes([school_permission("school.view")])
def detail(request, approval_id: int):
    _feature(request)
    a = get_object_or_404(Approval, pk=approval_id, school=request.school)
    if not _visible(request, a):
        raise Blocked("not_allowed", "You can't see this request.")
    return Response(approval_json(a, request))


@api_view(["POST"])
@permission_classes([school_permission("school.view")])
def decide(request, approval_id: int):
    """{action: approve | reject | send_back, reason, step}. reason is needed
    to reject or send back; step (optional) guards against two people
    acting on the same step at once."""
    _feature(request)
    a = get_object_or_404(Approval, pk=approval_id, school=request.school)
    step = request.data.get("step")
    try:
        a = services.decide(request, a, str(request.data.get("action", "")), str(request.data.get("reason", "")),
                            step=int(step) if str(step).isdigit() else None)
    except PermissionError as e:
        raise Blocked("not_your_step", str(e))
    a.refresh_from_db()
    return Response(approval_json(a, request))


# --- the school's own chains -------------------------------------------------

FIELDS = ("name", "kind", "steps", "remind_after_days", "later_steps_can_act", "owner_can_act",
          "allow_self_approval", "is_active")


def chain_json(c: ApprovalChain) -> dict:
    return {"id": c.pk, "name": c.name, "kind": c.kind, "kind_label": c.get_kind_display(), "steps": c.steps,
            "remind_after_days": c.remind_after_days, "later_steps_can_act": c.later_steps_can_act,
            "owner_can_act": c.owner_can_act, "allow_self_approval": c.allow_self_approval,
            "is_active": c.is_active,
            "waiting": c.approvals.filter(status=Approval.Status.PENDING).count()}


def _apply(c: ApprovalChain, data) -> None:
    for field in FIELDS:
        if field not in data:
            continue
        value = data[field]
        if field == "name":
            value = str(value).strip()[:80]
            if not value:
                raise ValidationError("Give the chain a name.")
        elif field == "kind":
            if value not in Kind.values:
                raise ValidationError(f"kind is one of: {', '.join(Kind.values)}.")
        elif field == "remind_after_days":
            if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= 30:
                raise ValidationError("remind_after_days is a whole number from 0 to 30.")
        elif field != "steps" and not isinstance(value, bool):
            raise ValidationError(f"{field} is true or false.")
        setattr(c, field, value)
    if ApprovalChain.objects.filter(school=c.school, name__iexact=c.name).exclude(pk=c.pk).exists():
        raise ValidationError("There is already a chain with that name.")
    c.save()


def _setup(request):
    if not can(request, "approvals.setup"):
        raise Blocked("not_allowed", "Your role can't change approval chains.")
    from plans.access import block_reason

    reason = block_reason(request.school, "approvals.setup", writing=True)
    if reason:
        raise Blocked(*reason)


@api_view(["GET", "POST"])
@permission_classes([school_permission("school.view")])
def chains(request):
    """GET: the school's chains, and the kinds of record they can approve.
    POST {name, kind, steps, remind_after_days, later_steps_can_act,
    owner_can_act, allow_self_approval}: make one."""
    if request.method == "POST":
        _setup(request)
        c = ApprovalChain(school=request.school, kind=request.data.get("kind", ""), name="")
        _apply(c, request.data)
        record(request, "approval.chain_made", f"Made the approval chain {c.name}", area=AREA,
               after=" → ".join(s["label"] for s in c.steps), target=c)
        return Response(chain_json(c), status=201)
    return Response({"chains": [chain_json(c) for c in ApprovalChain.objects.filter(school=request.school)],
                     "kinds": [{"key": k, "name": n} for k, n in Kind.choices]})


@api_view(["GET", "PATCH", "DELETE"])
@permission_classes([school_permission("school.view")])
def chain(request, chain_id: int):
    """Changes reach only requests started afterwards; ones on their way
    keep the steps they started with."""
    c = get_object_or_404(ApprovalChain, pk=chain_id, school=request.school)
    if request.method == "GET":
        return Response(chain_json(c))
    _setup(request)
    if request.method == "DELETE":
        if c.approvals.filter(status=Approval.Status.PENDING).exists():
            raise ValidationError("Requests are still waiting in this chain. Switch it off instead.")
        from schools.models import SchoolConfig

        if SchoolConfig.for_school(request.school).results_chain_id == c.pk:
            raise ValidationError("Results go through this chain. Choose another in the results settings first.")
        name = c.name
        try:
            c.delete()
        except ProtectedError:
            raise ValidationError("This chain is in use. Switch it off instead.")
        record(request, "approval.chain_deleted", f"Deleted the approval chain {name}", area=AREA)
        return Response(status=204)
    before = " → ".join(s["label"] for s in c.steps)
    _apply(c, request.data)
    record(request, "approval.chain_changed", f"Changed the approval chain {c.name}", area=AREA, before=before,
           after=" → ".join(s["label"] for s in c.steps), target=c)
    return Response(chain_json(c))
