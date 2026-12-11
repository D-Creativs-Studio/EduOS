from django.db import connection
from django.http import JsonResponse
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .permissions import school_permission


def health(request):
    """Up only if this server can reach the database."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except Exception:
        return JsonResponse({"ok": False}, status=503)
    return JsonResponse({"ok": True})


@api_view(["GET"])
@permission_classes([AllowAny])
def school_public(request):
    """What anyone may see about the school at this address: enough for its
    sign-in page. Nothing private."""
    school = request.tenant
    if school is None:
        return Response({"detail": "No school at this address.", "code": "no_school"}, status=404)
    return Response({"name": school.name, "motto": school.motto, "brand_colour": school.brand_colour,
                     "subdomain": school.subdomain})


@api_view(["GET"])
@permission_classes([school_permission("school.view")])
def school_detail(request):
    s = request.school
    return Response({
        "name": s.name, "school_id": s.school_id, "subdomain": s.subdomain, "id_code": s.id_code,
        "web_address": s.web_address, "kind": s.kind, "motto": s.motto, "brand_colour": s.brand_colour,
        "street": s.street, "city": s.city, "state": s.state, "phone": s.phone, "email": s.email,
        "registration_number": s.registration_number,
    })
