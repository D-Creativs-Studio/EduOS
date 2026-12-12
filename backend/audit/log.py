"""record(...) writes one audit entry. Call it from any view or service that
changes something a school would want to trace."""

from django.conf import settings

from .models import AuditEvent


def client_ip(request) -> str | None:
    if request is None:
        return None
    if settings.TRUST_X_FORWARDED_FOR:
        forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
        if forwarded:
            return forwarded.split(",")[0].strip() or None
    return request.META.get("REMOTE_ADDR") or None


def _role_names(school, roles) -> list[str]:
    if not roles:
        return []
    from schools.roles import names

    return names(school, roles)


def record(request, action: str, summary: str, *, area: str, school=None, actor=None,
           target=None, before: str = "", after: str = "") -> AuditEvent:
    if request is not None:
        school = school if school is not None else getattr(request, "school", None) or getattr(request, "tenant", None)
        user = getattr(request, "user", None)
        if actor is None and user is not None and user.is_authenticated:
            actor = user
    roles = getattr(request, "roles", []) if request is not None else []
    return AuditEvent.objects.create(
        school=school,
        actor=actor,
        actor_name=(actor.get_full_name() or actor.email) if actor else "",
        actor_role=", ".join(_role_names(school, roles))[:80],
        area=area,
        action=action,
        summary=summary[:300],
        target_type=type(target).__name__ if target is not None else "",
        target_id=str(target.pk) if target is not None else "",
        before=str(before),
        after=str(after),
        ip_address=client_ip(request),
        user_agent=(request.META.get("HTTP_USER_AGENT", "")[:300] if request is not None else ""),
    )
