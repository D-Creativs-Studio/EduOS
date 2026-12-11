"""
The base for every school API endpoint.

SchoolViewSet  only ever sees the request's school, checks the role table
               (read and write capabilities, or one per action), fills in
               the school on create, and writes each change to the audit log.
SchoolField    a link to another record (class arm, guardian, ...) that only
               accepts records from the same school; another school's ID
               reads as "doesn't exist".
"""

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from django.db.models import ProtectedError
from rest_framework import serializers, status, viewsets
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

from audit.log import record
from audit.models import AuditEvent

from .permissions import school_permission


class SchoolField(serializers.PrimaryKeyRelatedField):
    def get_queryset(self):
        request = self.context.get("request")
        school = getattr(request, "school", None)
        return self.queryset.filter(school=school) if school is not None else self.queryset.none()


class Pages(PageNumberPagination):
    page_size = 50
    page_size_query_param = "page_size"
    max_page_size = 500


class SchoolViewSet(viewsets.ModelViewSet):
    read_capability: str = "school.view"
    write_capability: str = "school.manage"
    action_capabilities: dict[str, str] = {}
    audit_area = AuditEvent.Area.SETTINGS
    allow_delete = True
    pagination_class = Pages

    def get_permissions(self):
        capability = self.action_capabilities.get(self.action)
        if capability is None:
            capability = self.read_capability if self.request.method in SAFE_METHODS else self.write_capability
        return [school_permission(capability)()]

    def get_queryset(self):
        school = getattr(self.request, "school", None)
        qs = super().get_queryset()
        return qs.filter(school=school) if school is not None else qs.none()

    def label(self, obj) -> str:
        return f"{obj._meta.verbose_name} {obj}"

    def perform_create(self, serializer):
        obj = serializer.save(school=self.request.school)
        record(self.request, f"{obj._meta.model_name}.added", f"Added {self.label(obj)}", area=self.audit_area, target=obj)

    def perform_update(self, serializer):
        before = {f: getattr(serializer.instance, f, None) for f in serializer.validated_data}
        obj = serializer.save()
        changed = [f for f, old in before.items() if getattr(obj, f, None) != old]
        if changed:
            record(self.request, f"{obj._meta.model_name}.changed",
                   f"Changed {self.label(obj)}: {', '.join(f.replace('_', ' ') for f in changed)}",
                   area=self.audit_area, target=obj,
                   before="; ".join(f"{f}={before[f]}" for f in changed),
                   after="; ".join(f"{f}={getattr(obj, f)}" for f in changed))

    def destroy(self, request, *args, **kwargs):
        if not self.allow_delete:
            raise MethodNotAllowed("DELETE", detail="This can't be deleted. Change its status instead.")
        return super().destroy(request, *args, **kwargs)

    def perform_destroy(self, instance):
        label = self.label(instance)
        instance.delete()
        record(self.request, f"{instance._meta.model_name}.removed", f"Removed {label}", area=self.audit_area)


def exception_handler(exc, context):
    """Model rules (Django ValidationError), records still in use and
    duplicates become clear 400 answers instead of server errors."""
    if isinstance(exc, DjangoValidationError):
        if hasattr(exc, "message_dict"):
            fields = exc.message_dict
            message = " ".join(m for ms in fields.values() for m in ms)
        else:
            fields, message = {}, " ".join(exc.messages)
        return Response({"detail": message, "code": "invalid", "fields": fields}, status=status.HTTP_400_BAD_REQUEST)
    if isinstance(exc, ProtectedError):
        return Response({"detail": "This is still in use, so it can't be removed.", "code": "in_use"},
                        status=status.HTTP_400_BAD_REQUEST)
    if isinstance(exc, IntegrityError):
        return Response({"detail": "That would clash with something that already exists.", "code": "conflict"},
                        status=status.HTTP_400_BAD_REQUEST)
    return drf_exception_handler(exc, context)
