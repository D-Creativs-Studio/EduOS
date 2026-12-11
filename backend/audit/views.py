from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from schools.permissions import school_permission

from .models import AuditEvent


@api_view(["GET"])
@permission_classes([school_permission("audit.view")])
def audit_list(request):
    events = AuditEvent.objects.for_school(request.school).select_related("school")
    area = request.query_params.get("area")
    if area in AuditEvent.Area.values:
        events = events.filter(area=area)
    return Response([
        {
            "id": e.display_id,
            "at": e.created_at.isoformat(),
            "who": e.actor_name or "EduOS",
            "role": e.actor_role or ("System" if not e.actor_name else ""),
            "what": e.summary,
            "area": e.area,
            "before": e.before,
            "after": e.after,
        }
        for e in events[:200]
    ])
