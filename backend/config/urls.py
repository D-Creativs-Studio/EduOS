from django.contrib import admin
from django.urls import path

from schools.views import health

urlpatterns = [
    path("admin/", admin.site.urls),
    # The load balancer checks this to know a server is fit to take traffic.
    path("api/health", health),
]
