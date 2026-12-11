from django.contrib import admin
from django.urls import include, path

from audit.views import audit_list
from people.views import staff_access
from schools.views import health, school_detail, school_public

urlpatterns = [
    path("admin/", admin.site.urls),
    # The load balancer checks this to know a server is fit to take traffic.
    path("api/health", health),
    path("api/auth/", include("accounts.urls")),
    path("api/school/public", school_public),
    path("api/school", school_detail),
    path("api/staff/<str:staff_id>/access", staff_access),
    path("api/audit", audit_list),
]
