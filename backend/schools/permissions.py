"""
What people may do in a school. Views name a capability; whether the person
has it comes from their roles in that school, which the school sets up
itself (schools/roles.py) starting from the defaults in
schools/capabilities.py. The frontend is told the signed-in person's
capabilities so it can hide what they can't use.

Parents and students only ever see their own children or themselves; those
checks belong to the views that show that data.
"""

from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .capabilities import CAPABILITIES


def capabilities_for(request) -> list[str]:
    return sorted(_held(request))


def _held(request) -> set[str]:
    """The person's capabilities in the request's school, worked out once
    per request (and again if their roles change, e.g. at sign-in)."""
    school = getattr(request, "school", None)
    roles = tuple(getattr(request, "roles", []) or [])
    key = (getattr(school, "pk", None), roles)
    cached = getattr(request, "_eduos_caps", None)
    if cached is None or cached[0] != key:
        from .roles import capabilities_of

        cached = (key, capabilities_of(school, roles) if school is not None else set())
        request._eduos_caps = cached
    return cached[1]


def can(request, capability: str) -> bool:
    if capability not in CAPABILITIES:
        raise KeyError(f"Unknown capability: {capability}")
    return capability in _held(request)


class Blocked(APIException):
    """A 403 that also says why, so the app can send the person to the
    right screen (change password, set up two-step, ...)."""

    status_code = status.HTTP_403_FORBIDDEN

    def __init__(self, code: str, message: str):
        super().__init__({"detail": message, "code": code})


def check_account_ready(request):
    """Refuse school data until a one-time password is changed and, for
    senior roles, two-step verification is set up."""
    user = request.user
    if user.must_change_password:
        raise Blocked("password_change_required", "Please choose a new password first.")
    if not user.two_step_enabled and user.two_step_required:
        raise Blocked("two_step_setup_required", "Please set up two-step verification first.")


def school_permission(capability: str):
    """Permission class for a view: the person is signed in, belongs to the
    school the request is for, and one of their roles has the capability."""
    if capability not in CAPABILITIES:
        raise KeyError(f"Unknown capability: {capability}")

    class HasCapability(BasePermission):
        def has_permission(self, request, view):
            if not (request.user and request.user.is_authenticated):
                return False
            check_account_ready(request)
            if getattr(request, "school", None) is None:
                raise Blocked("not_a_member", "You don't have access to this school.")
            if not can(request, capability):
                raise Blocked("not_allowed", "Your role can't do this.")
            from plans.access import block_reason

            reason = block_reason(request.school, capability, writing=request.method not in SAFE_METHODS)
            if reason is not None:
                raise Blocked(*reason)
            return True

    HasCapability.__name__ = f"Can_{capability.replace('.', '_')}"
    return HasCapability
