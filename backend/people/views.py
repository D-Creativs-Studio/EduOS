from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from schools.permissions import school_permission

from .models import Staff
from .services import AccessError, give_access, remove_access


@api_view(["POST", "DELETE"])
@permission_classes([school_permission("staff.manage")])
def staff_access(request, staff_id: str):
    """POST gives the staff member a login (the reply holds a one-time
    password for a new account, shown once). DELETE takes it away."""
    staff = get_object_or_404(Staff.objects.for_school(request.school), staff_id=staff_id.upper())
    if request.method == "DELETE":
        if staff.user_id == request.user.pk:
            return Response({"detail": "You can't remove your own access.", "code": "own_access"}, status=400)
        remove_access(request, staff)
        return Response(status=status.HTTP_204_NO_CONTENT)
    try:
        return Response(give_access(request, staff))
    except AccessError as exc:
        return Response({"detail": str(exc), "code": "cannot_give_access"}, status=400)
