"""Giving staff a login, and taking it away when they leave."""

import secrets

from django.db import transaction

from accounts.models import User
from audit.log import record
from audit.models import AuditEvent
from schools.models import Membership, Role

from .models import Staff

# What each job on the staff form can do in EduOS (see schools/permissions.py).
JOB_ROLES: dict[str, list[str]] = {
    Staff.JobRole.PROPRIETOR: [Role.PROPRIETOR],
    Staff.JobRole.PRINCIPAL: [Role.PRINCIPAL],
    Staff.JobRole.VICE_PRINCIPAL: [Role.HOD, Role.TEACHER],
    Staff.JobRole.HOD: [Role.HOD, Role.TEACHER],
    Staff.JobRole.TEACHER: [Role.TEACHER],
    Staff.JobRole.BURSAR: [Role.BURSAR],
    Staff.JobRole.ADMIN_OFFICER: [Role.ADMIN_OFFICER],
}

_PASSWORD_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"


def one_time_password() -> str:
    """12 characters, no look-alikes, easy to type from an email."""
    raw = "".join(secrets.choice(_PASSWORD_ALPHABET) for _ in range(12))
    return f"{raw[:4]}-{raw[4:8]}-{raw[8:]}"


class AccessError(Exception):
    pass


def check_roles(request, school, roles) -> list[str]:
    """The roles must be switched on staff roles. Someone who doesn't manage
    roles can't hand out the powerful capabilities (money, settings, staff
    access, the audit log) they don't have themselves."""
    from schools.capabilities import TWO_STEP_CAPABILITIES
    from schools.permissions import _held
    from schools.roles import staff_roles

    guarded = TWO_STEP_CAPABILITIES | {"staff.manage", "audit.view"}

    allowed = staff_roles(school)
    if not isinstance(roles, list) or not roles or not all(isinstance(r, str) and r in allowed for r in roles):
        raise AccessError(f"Roles are one or more of: {', '.join(sorted(allowed))}.")
    if request is not None and getattr(request, "school", None) is not None:
        mine = _held(request)
        if "roles.manage" not in mine:
            beyond = sorted(({c for r in roles for c in allowed[r].capabilities} & guarded) - mine)
            if beyond:
                raise AccessError("You can't give a role that can do more than you can. Ask the proprietor.")
    return sorted(set(roles))


@transaction.atomic
def give_access(request, staff: Staff, roles: list[str] | None = None) -> dict:
    """Create (or reuse) the person's account and give them roles in this
    school: the ones asked for, or else the usual ones for their job. A new
    account gets a one-time password, which is returned once and must be
    changed at first sign-in."""
    email = (staff.email or "").strip().lower()
    if not email:
        raise AccessError("Add their email address first; their login details go there.")
    if staff.status == Staff.Status.LEFT:
        raise AccessError("They have left the school.")

    password = None
    user = User.objects.filter(email=email).first()
    if user is None:
        password = one_time_password()
        user = User.objects.create_user(email, password, first_name=staff.first_name, last_name=staff.surname,
                                        phone=staff.phone, must_change_password=True)

    chosen = roles is not None
    if roles is None:
        from schools.roles import staff_roles

        on = staff_roles(staff.school)
        roles = [str(r) for r in JOB_ROLES[staff.job_role] if r in on] or [Role.TEACHER]
    roles = check_roles(request, staff.school, roles)
    membership, created = Membership.objects.get_or_create(user=user, school=staff.school, defaults={"roles": roles})
    if not created:
        # Roles asked for replace theirs; the job's usual roles add to them.
        membership.roles = roles if chosen else sorted(set(membership.roles) | set(roles))
        membership.is_active = True
        membership.save()

    staff.user = user
    staff.save(update_fields=["user", "updated_at"])
    from schools.roles import names

    record(request, "staff.access_given",
           f"Gave {staff.full_name} ({staff.staff_id}) a login as {', '.join(names(staff.school, membership.roles))}",
           area=AuditEvent.Area.PEOPLE, school=staff.school, target=staff)
    return {"email": email, "roles": membership.roles, "one_time_password": password}


@transaction.atomic
def remove_access(request, staff: Staff) -> None:
    """Called when someone leaves: they can no longer open this school."""
    if staff.user_id:
        Membership.objects.filter(user_id=staff.user_id, school=staff.school).update(is_active=False)
    record(request, "staff.access_removed", f"Removed {staff.full_name}'s access ({staff.staff_id})",
           area=AuditEvent.Area.PEOPLE, school=staff.school, target=staff)
