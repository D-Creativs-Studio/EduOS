from django.db import transaction
from django.db.models import Count, Q
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response

from audit.log import record
from people.models import Staff
from schools.api import SchoolField, SchoolViewSet

from .models import AcademicSession, ClassArm, ClassSubject, Level, Subject, Term


class SessionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicSession
        fields = ["id", "name", "starts_on", "ends_on"]


class TermSerializer(serializers.ModelSerializer):
    session = SchoolField(queryset=AcademicSession.objects.all())
    name = serializers.CharField(source="__str__", read_only=True)

    class Meta:
        model = Term
        fields = ["id", "session", "number", "name", "starts_on", "ends_on", "fees_due_on", "is_current"]
        read_only_fields = ["is_current"]


class LevelSerializer(serializers.ModelSerializer):
    class Meta:
        model = Level
        fields = ["id", "name", "order"]


class ClassArmSerializer(serializers.ModelSerializer):
    level = SchoolField(queryset=Level.objects.all())
    form_teacher = SchoolField(queryset=Staff.objects.all(), allow_null=True, required=False)
    full_name = serializers.CharField(source="__str__", read_only=True)
    form_teacher_name = serializers.CharField(source="form_teacher.full_name", read_only=True, default=None)
    students = serializers.IntegerField(read_only=True, default=None, help_text="In the current session.")

    class Meta:
        model = ClassArm
        fields = ["id", "level", "name", "full_name", "form_teacher", "form_teacher_name", "is_active", "students"]


class SubjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subject
        fields = ["id", "name", "code", "department"]


class ClassSubjectSerializer(serializers.ModelSerializer):
    class_arm = SchoolField(queryset=ClassArm.objects.all())
    subject = SchoolField(queryset=Subject.objects.all())
    teacher = SchoolField(queryset=Staff.objects.all(), allow_null=True, required=False)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    teacher_name = serializers.CharField(source="teacher.full_name", read_only=True, default=None)

    class Meta:
        model = ClassSubject
        fields = ["id", "class_arm", "subject", "subject_name", "teacher", "teacher_name"]


def current_term(school) -> Term | None:
    return Term.objects.filter(school=school, is_current=True).select_related("session").first()


class SessionViewSet(SchoolViewSet):
    queryset = AcademicSession.objects.all()
    serializer_class = SessionSerializer


class TermViewSet(SchoolViewSet):
    queryset = Term.objects.select_related("session")
    serializer_class = TermSerializer

    @action(detail=True, methods=["post"], url_path="make-current")
    def make_current(self, request, pk=None):
        term = self.get_object()
        with transaction.atomic():
            Term.objects.filter(school=request.school, is_current=True).exclude(pk=term.pk).update(is_current=False)
            Term.objects.filter(pk=term.pk).update(is_current=True)
        term.refresh_from_db()
        record(request, "term.made_current", f"Made {term} the current term", area=self.audit_area, target=term)
        return Response(TermSerializer(term, context=self.get_serializer_context()).data)


class LevelViewSet(SchoolViewSet):
    queryset = Level.objects.all()
    serializer_class = LevelSerializer
    write_capability = "classes.manage"


class ClassArmViewSet(SchoolViewSet):
    queryset = ClassArm.objects.select_related("level", "form_teacher")
    serializer_class = ClassArmSerializer
    write_capability = "classes.manage"

    def get_queryset(self):
        qs = super().get_queryset()
        term = current_term(getattr(self.request, "school", None))
        if term is not None:
            qs = qs.annotate(students=Count("enrolments", filter=Q(enrolments__session=term.session_id), distinct=True))
        return qs


class SubjectViewSet(SchoolViewSet):
    queryset = Subject.objects.all()
    serializer_class = SubjectSerializer
    write_capability = "classes.manage"


class ClassSubjectViewSet(SchoolViewSet):
    queryset = ClassSubject.objects.select_related("subject", "teacher", "class_arm")
    serializer_class = ClassSubjectSerializer
    write_capability = "classes.manage"

    def get_queryset(self):
        qs = super().get_queryset()
        arm = self.request.query_params.get("class_arm")
        return qs.filter(class_arm=arm) if arm and arm.isdigit() else qs
