"""The school's role builder: switch built-in roles on or off, rename them,
change what they can do, and make the school's own roles."""

from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from audit.log import record
from audit.models import AuditEvent
from plans.features import CAPABILITY_FEATURES

from . import roles
from .capabilities import FAMILY_CAPABILITIES, LABELS
from .permissions import Blocked, can, school_permission

AREA = AuditEvent.Area.SECURITY


def role_json(school, info) -> dict:
    return {"key": info.key, "name": info.name, "builtin": info.builtin, "active": info.active,
            "family": info.family, "changed": info.changed, "two_step": info.two_step,
            "capabilities": sorted(info.capabilities), "members": roles.members_with(school, info.key)}


def _manage(request):
    if not can(request, "roles.manage"):
        raise Blocked("not_allowed", "Only the proprietor changes roles.")


def _caps(value):
    if value is None:
        return None
    if not isinstance(value, list):
        raise Blocked("invalid", "capabilities is a list.")
    return value


@api_view(["GET", "POST"])
@permission_classes([school_permission("school.view")])
def role_list(request):
    """GET: every role (on and off) and every capability a role can have,
    grouped and described for the role builder. POST {name, capabilities}:
    make a role (proprietor)."""
    if request.method == "POST":
        _manage(request)
        made = roles.create(request.school, request.data.get("name", ""), _caps(request.data.get("capabilities")) or [])
        record(request, "roles.made", f"Made the role {made.name} ({len(made.capabilities)} capabilities)", area=AREA,
               after=", ".join(made.capabilities))
        return Response(role_json(request.school, roles.roles_for(request.school)[made.key]), status=201)
    return Response({
        "roles": [role_json(request.school, r) for r in roles.roles_for(request.school).values()],
        "capabilities": [{"key": k, "group": g, "description": d, "package_feature": CAPABILITY_FEATURES.get(k)}
                         for k, (g, d) in LABELS.items() if k not in FAMILY_CAPABILITIES],
    })


@api_view(["PATCH", "DELETE"])
@permission_classes([school_permission("roles.manage")])
def role_detail(request, key: str):
    """PATCH any of {name, capabilities (null: a built-in role's usual
    ones), active}. DELETE: a role the school made, once nobody has it."""
    before = roles.roles_for(request.school).get(key)
    if request.method == "DELETE":
        roles.delete(request.school, key)
        record(request, "roles.deleted", f"Deleted the role {before.name if before else key}", area=AREA)
        return Response(status=204)
    data = request.data
    row = roles.change(request.school, key, name=data.get("name"),
                       capabilities=_caps(data["capabilities"]) if "capabilities" in data else ...,
                       active=data.get("active"))
    after = roles.roles_for(request.school)[row.key]
    what = []
    if before.name != after.name:
        what.append(f"renamed from {before.name}")
    if before.active != after.active:
        what.append("switched on" if after.active else "switched off")
    if before.capabilities != after.capabilities:
        added, removed = after.capabilities - before.capabilities, before.capabilities - after.capabilities
        what.append(f"can now also {', '.join(sorted(added))}" if added else "")
        what.append(f"can no longer {', '.join(sorted(removed))}" if removed else "")
    record(request, "roles.changed", f"Changed the role {after.name}: {'; '.join(w for w in what if w) or 'no change'}",
           area=AREA, before=", ".join(sorted(before.capabilities)), after=", ".join(sorted(after.capabilities)))
    return Response(role_json(request.school, after))
