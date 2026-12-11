from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response

from schools.permissions import school_permission

from .access import summary
from .features import FEATURES
from .models import Plan


@api_view(["GET"])
@permission_classes([school_permission("school.view")])
def my_plan(request):
    """The school's package, and the packages it could move to."""
    return Response({
        "current": summary(request.school),
        "plans": [
            {"code": p.code, "name": p.name, "price_per_student": p.price_per_student, "student_limit": p.student_limit,
             "sms_per_term": p.sms_per_term, "features": [{"key": f, "name": FEATURES[f]} for f in p.features]}
            for p in Plan.objects.filter(is_public=True)
        ],
    })
