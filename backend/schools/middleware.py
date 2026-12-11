"""
Attaches the current school to each request as request.school. The school is
named by the X-School header (its slug), and only counts if the signed-in
user belongs to it; otherwise request.school is None and tenant queries
return nothing.
"""

from .models import Membership


class TenantMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request.school = None
        request.roles = []
        slug = request.headers.get("X-School", "").strip()
        user = getattr(request, "user", None)
        if slug and user is not None and user.is_authenticated:
            membership = Membership.objects.select_related("school").filter(user=user, school__slug=slug).first()
            if membership is not None:
                request.school = membership.school
                request.roles = list(membership.roles)
        return self.get_response(request)
