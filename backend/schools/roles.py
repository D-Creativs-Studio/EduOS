"""
A school's roles: the built-in ones it has switched on (renamed or changed
as it likes) and the ones it made itself.
"""

import re
from dataclasses import dataclass

from django.core.exceptions import ValidationError
from django.db import transaction

from .capabilities import CAPABILITIES, FAMILY, TWO_STEP_CAPABILITIES
from .models import Membership, Role, SchoolRole, SENIOR_ROLES

BUILTIN_DEFAULTS = {role: frozenset(cap for cap, roles in CAPABILITIES.items() if role in roles) for role in Role.values}


@dataclass(frozen=True)
class RoleInfo:
    key: str
    name: str
    builtin: bool
    active: bool
    capabilities: frozenset
    family: bool
    changed: bool  # a built-in role whose capabilities the school changed

    @property
    def two_step(self) -> bool:
        return (self.key in SENIOR_ROLES) or bool(self.capabilities & TWO_STEP_CAPABILITIES)


def roles_for(school) -> dict[str, RoleInfo]:
    """Every role the school has, on or off, by key."""
    rows = {r.key: r for r in SchoolRole.objects.filter(school=school)} if school is not None else {}
    out = {}
    for key, label in Role.choices:
        row = rows.pop(key, None)
        caps = BUILTIN_DEFAULTS[key] if row is None or row.capabilities is None else frozenset(row.capabilities)
        out[key] = RoleInfo(key=key, name=row.name if row else label, builtin=True,
                            active=row.is_active if row else True, capabilities=caps, family=key in FAMILY,
                            changed=row is not None and row.capabilities is not None)
    for key, row in rows.items():
        out[key] = RoleInfo(key=key, name=row.name, builtin=False, active=row.is_active,
                            capabilities=frozenset(row.capabilities or []), family=False, changed=False)
    return out


def capabilities_of(school, keys) -> set[str]:
    roles = roles_for(school)
    held: set[str] = set()
    for key in keys:
        info = roles.get(key)
        if info is not None and info.active:
            held |= info.capabilities
    return held


def names(school, keys) -> list[str]:
    roles = roles_for(school)
    return [roles[k].name if k in roles else k for k in keys]


def needs_two_step(school, keys) -> bool:
    roles = roles_for(school)
    return any(roles[k].active and roles[k].two_step for k in keys if k in roles)


def staff_roles(school) -> dict[str, RoleInfo]:
    """Roles that can be given to staff, or hold an approval step."""
    return {k: r for k, r in roles_for(school).items() if r.active and not r.family}


def _key_for(school, name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:30] or "role"
    taken = set(roles_for(school))
    key, n = base, 2
    while key in taken:
        key, n = f"{base}-{n}", n + 1
    return key


def members_with(school, key: str) -> int:
    # JSON "contains" isn't on every database, so count in Python.
    return sum(key in m.roles for m in Membership.objects.filter(school=school, is_active=True).only("roles"))


@transaction.atomic
def create(school, name: str, capabilities: list[str]) -> SchoolRole:
    name = (name or "").strip()[:60]
    if name.casefold() in {r.name.casefold() for r in roles_for(school).values()}:
        raise ValidationError("There is already a role with that name.")
    return SchoolRole.objects.create(school=school, key=_key_for(school, name), name=name, builtin=False,
                                     capabilities=list(capabilities or []))


@transaction.atomic
def change(school, key: str, *, name=None, capabilities=..., active=None) -> SchoolRole:
    """capabilities=None on a built-in role puts back its usual ones."""
    roles = roles_for(school)
    if key not in roles:
        raise ValidationError("Unknown role.")
    info = roles[key]
    row = SchoolRole.objects.filter(school=school, key=key).first() or SchoolRole(
        school=school, key=key, name=info.name, builtin=info.builtin, capabilities=None)
    if name is not None:
        name = str(name).strip()[:60]
        if name.casefold() in {r.name.casefold() for k, r in roles.items() if k != key}:
            raise ValidationError("There is already a role with that name.")
        row.name = name
    if capabilities is not ...:
        if capabilities is None and not info.builtin:
            raise ValidationError("A role the school made has no usual capabilities to go back to.")
        row.capabilities = capabilities
    if active is not None:
        row.is_active = bool(active)
    row.save()
    return row


def delete(school, key: str) -> None:
    row = SchoolRole.objects.filter(school=school, key=key, builtin=False).first()
    if row is None:
        raise ValidationError("Only a role the school made can be deleted; switch a built-in role off instead.")
    count = members_with(school, key)
    if count:
        raise ValidationError(f"{count} people have this role. Give them another role first, or switch it off.")
    row.delete()
