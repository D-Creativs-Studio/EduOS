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


@transaction.atomic
def give_access(request, staff: Staff) -> dict:
    """Create (or reuse) the person's account and give them the roles for
    their job in this school. A new account gets a one-time password, which
    is returned once and must be changed at first sign-in."""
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

    roles = [str(r) for r in JOB_ROLES[staff.job_role]]
    membership, created = Membership.objects.get_or_create(user=user, school=staff.school, defaults={"roles": roles})
    if not created:
        membership.roles = sorted(set(membership.roles) | set(roles))
        membership.is_active = True
        membership.save()

    staff.user = user
    staff.save(update_fields=["user", "updated_at"])
    record(request, "staff.access_given", f"Gave {staff.full_name} ({staff.staff_id}) a login as {staff.get_job_role_display()}",
           area=AuditEvent.Area.PEOPLE, school=staff.school, target=staff)
    return {"email": email, "roles": membership.roles, "one_time_password": password}


@transaction.atomic
def remove_access(request, staff: Staff) -> None:
    """Called when someone leaves: they can no longer open this school."""
    if staff.user_id:
        Membership.objects.filter(user_id=staff.user_id, school=staff.school).update(is_active=False)
    record(request, "staff.access_removed", f"Removed {staff.full_name}'s access ({staff.staff_id})",
           area=AuditEvent.Area.PEOPLE, school=staff.school, target=staff)
