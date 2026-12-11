"""
What each role may do in a school. This table is the one place the rules
live: API views name a capability, and the frontend is told the signed-in
person's capabilities so it can hide what they can't use.

Parents and students only ever see their own children or themselves; those
checks belong to the views that show that data.
"""

from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import Role

R = Role
STAFF = {R.PROPRIETOR, R.AUTOMATION_ADMIN, R.BURSAR, R.ADMIN_OFFICER, R.PRINCIPAL, R.HOD, R.TEACHER}
TEACHING = {R.TEACHER, R.HOD}

CAPABILITIES: dict[str, set[str]] = {
    "school.view": STAFF,
    "school.manage": {R.PROPRIETOR, R.PRINCIPAL},
    "students.view": STAFF,
    "students.manage": {R.PROPRIETOR, R.PRINCIPAL, R.ADMIN_OFFICER},
    "staff.view": STAFF - TEACHING,  # teachers see colleagues through their classes
    "staff.manage": {R.PROPRIETOR, R.PRINCIPAL, R.ADMIN_OFFICER},
    "classes.manage": {R.PROPRIETOR, R.PRINCIPAL, R.ADMIN_OFFICER},
    "attendance.take": TEACHING,  # their own classes only; checked in the view
    "attendance.view": STAFF - {R.BURSAR, R.AUTOMATION_ADMIN},
    "results.enter": TEACHING,     # their own subjects only
    "results.view": {R.PROPRIETOR, R.PRINCIPAL, R.HOD, R.TEACHER},  # PRD: bursar has no results access
    "results.setup": {R.PROPRIETOR, R.PRINCIPAL},  # score split, grades, report card template
    "results.approve_department": {R.HOD},
    "results.publish": {R.PROPRIETOR, R.PRINCIPAL},
    "fees.view": {R.PROPRIETOR, R.BURSAR, R.PRINCIPAL},
    "fees.record_payment": {R.PROPRIETOR, R.BURSAR},
    "fees.manage": {R.PROPRIETOR, R.BURSAR},
    "fees.approve_discount": {R.PROPRIETOR, R.PRINCIPAL},
    "fees.online_link": {R.PROPRIETOR, R.BURSAR},  # Paystack payment links
    "staff.salary": {R.PROPRIETOR, R.BURSAR},  # salary bank details
    "messages.send": {R.PROPRIETOR, R.PRINCIPAL, R.ADMIN_OFFICER, R.AUTOMATION_ADMIN},
    "workflows.manage": {R.PROPRIETOR, R.AUTOMATION_ADMIN},
    "approvals.decide": {R.PROPRIETOR, R.PRINCIPAL, R.HOD, R.BURSAR},
    "audit.view": {R.PROPRIETOR, R.PRINCIPAL},
}


def capabilities_for(roles) -> list[str]:
    held = set(roles)
    return sorted(name for name, allowed in CAPABILITIES.items() if held & allowed)


def can(request, capability: str) -> bool:
    if capability not in CAPABILITIES:
        raise KeyError(f"Unknown capability: {capability}")
    return bool(set(getattr(request, "roles", [])) & CAPABILITIES[capability])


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
