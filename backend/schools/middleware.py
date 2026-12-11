"""
Works out which school a request is for.

  request.tenant  The school named by the address (academia.eduos.com) or, for
                  the app and local work, by the X-School header (its
                  subdomain). Public: anyone may see which school a page is for,
                  e.g. on its sign-in page.
  request.school  The same school, but only when the signed-in user belongs to
                  it. All school data is read through this, so a person can
                  never see a school they don't belong to.
  request.roles   That user's roles in the school.
"""

from django.conf import settings

from .models import Membership, School


def subdomain_from_host(host: str) -> str | None:
    """'academia.eduos.com' -> 'academia'; anything else -> None."""
    host = host.split(":", 1)[0].lower().rstrip(".")
    suffix = "." + settings.EDUOS_ROOT_DOMAIN
    if not host.endswith(suffix):
        return None
    label = host[: -len(suffix)]
    return label if label and "." not in label else None


class TenantMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request.tenant = None
        request.school = None
        request.roles = []

        subdomain = subdomain_from_host(request.get_host()) or request.headers.get("X-School", "").strip().lower()
        if subdomain:
            request.tenant = School.objects.filter(subdomain=subdomain).first()

        user = getattr(request, "user", None)
        if request.tenant is not None and user is not None and user.is_authenticated:
            membership = Membership.objects.filter(user=user, school=request.tenant, is_active=True).first()
            if membership is not None:
                request.school = request.tenant
                request.roles = list(membership.roles)
        return self.get_response(request)
