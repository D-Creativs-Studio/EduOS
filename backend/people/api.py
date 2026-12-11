from django.db import transaction
from django.db.models import Prefetch, Q
from django.utils import timezone
from rest_framework import serializers
from rest_framework.decorators import action
from rest_framework.response import Response

from academics.api import current_term
from academics.models import AcademicSession, ClassArm
from audit.log import record
from audit.models import AuditEvent
from schools.api import SchoolField, SchoolViewSet
from plans.access import LimitReached, check_student_limit
from schools.permissions import Blocked, can

from .models import Enrolment, Guardian, Staff, Student, StudentGuardian
from .services import remove_access

PEOPLE = AuditEvent.Area.PEOPLE
SALARY_FIELDS = ["bank_name", "account_number", "account_name"]


class StaffSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    has_login = serializers.SerializerMethodField()

    class Meta:
        model = Staff
        exclude = ["school", "user"]
        read_only_fields = ["staff_id", "created_at", "updated_at"]

    def get_has_login(self, obj) -> bool:
        return obj.user_id is not None

    def get_fields(self):
        fields = super().get_fields()
        # Salary bank details: only the proprietor and the bursar.
        if not can(self.context["request"], "staff.salary"):
            for name in SALARY_FIELDS:
                fields.pop(name, None)
        return fields


class StaffViewSet(SchoolViewSet):
    queryset = Staff.objects.all()
    serializer_class = StaffSerializer
    read_capability = "staff.view"
    write_capability = "staff.manage"
    audit_area = PEOPLE
    allow_delete = False  # set status to "left" instead

    def label(self, obj):
        return f"staff member {obj.full_name} ({obj.staff_id})"

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("status") in Staff.Status.values:
            qs = qs.filter(status=p["status"])
        if p.get("job_role") in Staff.JobRole.values:
            qs = qs.filter(job_role=p["job_role"])
        if q := p.get("q", "").strip():
            qs = qs.filter(Q(first_name__icontains=q) | Q(surname__icontains=q) | Q(staff_id__icontains=q) | Q(email__icontains=q))
        return qs

    def perform_update(self, serializer):
        was = serializer.instance.status
        super().perform_update(serializer)
        if was != Staff.Status.LEFT and serializer.instance.status == Staff.Status.LEFT:
            remove_access(self.request, serializer.instance)


class GuardianBrief(serializers.ModelSerializer):
    id = serializers.IntegerField(source="guardian.id")
    link_id = serializers.IntegerField(source="id")
    parent_id = serializers.CharField(source="guardian.parent_id")
    name = serializers.CharField(source="guardian.__str__")
    phone = serializers.CharField(source="guardian.phone")

    class Meta:
        model = StudentGuardian
        fields = ["id", "link_id", "parent_id", "name", "phone", "relationship", "is_primary", "pays_fees", "has_consent"]


class StudentSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    admission_number = serializers.CharField(required=False, allow_blank=True, max_length=30)
    current_class = serializers.SerializerMethodField()
    guardians = GuardianBrief(source="guardian_links", many=True, read_only=True)
    class_arm = SchoolField(queryset=ClassArm.objects.all(), write_only=True, required=False, allow_null=True,
                            help_text="Put the student in this class for the current session.")

    class Meta:
        model = Student
        fields = ["id", "admission_number", "first_name", "middle_name", "surname", "full_name", "gender",
                  "date_of_birth", "state_of_origin", "nlin", "admitted_on", "status", "current_class", "class_arm", "guardians"]

    def get_current_class(self, obj):
        session = self.context.get("session")
        if session is None:
            return None
        for e in obj.enrolments.all():  # prefetched
            if e.session_id == session.pk:
                return {"id": e.class_arm_id, "name": str(e.class_arm)}
        return None

    def save(self, **kwargs):
        arm = self.validated_data.pop("class_arm", "unset")
        with transaction.atomic():
            student = super().save(**kwargs)
            session = self.context.get("session")
            if arm != "unset" and session is not None:
                if arm is None:
                    Enrolment.objects.filter(student=student, session=session).delete()
                else:
                    Enrolment.objects.update_or_create(student=student, session=session,
                                                       defaults={"school": student.school, "class_arm": arm})
        return student


class StudentViewSet(SchoolViewSet):
    queryset = Student.objects.all()
    serializer_class = StudentSerializer
    read_capability = "students.view"
    write_capability = "students.manage"
    audit_area = PEOPLE
    allow_delete = False  # withdrawn or graduated instead

    def label(self, obj):
        return f"student {obj.full_name} ({obj.admission_number})"

    def perform_create(self, serializer):
        try:
            check_student_limit(self.request.school)
        except LimitReached as exc:
            raise Blocked("student_limit", str(exc))
        super().perform_create(serializer)

    def perform_update(self, serializer):
        # Bringing back a withdrawn student counts towards the limit too.
        if serializer.instance.status != Student.Status.ACTIVE and serializer.validated_data.get("status") == Student.Status.ACTIVE:
            try:
                check_student_limit(self.request.school)
            except LimitReached as exc:
                raise Blocked("student_limit", str(exc))
        super().perform_update(serializer)

    def session(self):
        term = current_term(getattr(self.request, "school", None))
        return term.session if term else None

    def get_serializer_context(self):
        return {**super().get_serializer_context(), "session": self.session()}

    def get_queryset(self):
        qs = super().get_queryset().prefetch_related(
            Prefetch("enrolments", queryset=Enrolment.objects.select_related("class_arm__level")),
            Prefetch("guardian_links", queryset=StudentGuardian.objects.select_related("guardian")),
        )
        p = self.request.query_params
        session = self.session()
        if p.get("status") in Student.Status.values:
            qs = qs.filter(status=p["status"])
        if p.get("class_arm", "").isdigit() and session is not None:
            qs = qs.filter(enrolments__session=session, enrolments__class_arm=p["class_arm"])
        if p.get("no_nlin") == "true":
            qs = qs.filter(nlin="")
        if p.get("no_class") == "true" and session is not None:
            qs = qs.exclude(enrolments__session=session)
        if q := p.get("q", "").strip():
            qs = qs.filter(Q(first_name__icontains=q) | Q(surname__icontains=q) | Q(admission_number__icontains=q))
        return qs.distinct()


class GuardianSerializer(serializers.ModelSerializer):
    children = serializers.SerializerMethodField()

    class Meta:
        model = Guardian
        fields = ["id", "parent_id", "title", "full_name", "phone", "email", "address", "occupation", "children"]
        read_only_fields = ["parent_id"]

    def get_children(self, obj):
        return [{"id": link.student_id, "name": link.student.full_name, "relationship": link.relationship}
                for link in obj.student_links.all()]


class GuardianViewSet(SchoolViewSet):
    queryset = Guardian.objects.prefetch_related(Prefetch("student_links", queryset=StudentGuardian.objects.select_related("student")))
    serializer_class = GuardianSerializer
    read_capability = "students.view"
    write_capability = "students.manage"
    audit_area = PEOPLE
    allow_delete = False

    def label(self, obj):
        return f"parent {obj} ({obj.parent_id})"

    def get_queryset(self):
        qs = super().get_queryset()
        if q := self.request.query_params.get("q", "").strip():
            qs = qs.filter(Q(full_name__icontains=q) | Q(phone__icontains=q) | Q(parent_id__icontains=q))
        if self.request.query_params.get("no_phone") == "true":
            qs = qs.filter(phone="")
        return qs


class GuardianLinkSerializer(serializers.ModelSerializer):
    student = SchoolField(queryset=Student.objects.all())
    guardian = SchoolField(queryset=Guardian.objects.all())

    class Meta:
        model = StudentGuardian
        fields = ["id", "student", "guardian", "relationship", "is_primary", "pays_fees",
                  "consent_given_at", "consent_method", "consent_version", "consent_withdrawn_at", "has_consent"]
        read_only_fields = ["consent_given_at", "consent_method", "consent_version", "consent_withdrawn_at"]


class GuardianLinkViewSet(SchoolViewSet):
    """Which parent belongs to which student, and the parent's consent."""

    queryset = StudentGuardian.objects.select_related("student", "guardian")
    serializer_class = GuardianLinkSerializer
    read_capability = "students.view"
    write_capability = "students.manage"
    audit_area = PEOPLE

    def label(self, obj):
        return f"{obj.guardian} as {obj.get_relationship_display().lower()} of {obj.student.full_name}"

    @action(detail=True, methods=["post", "delete"])
    def consent(self, request, pk=None):
        """POST records consent (method, version of the privacy notice);
        DELETE records that it was withdrawn."""
        link = self.get_object()
        if request.method == "DELETE":
            StudentGuardian.objects.filter(pk=link.pk).update(consent_withdrawn_at=timezone.now())
            summary = f"Recorded that {link.guardian} withdrew consent for {link.student.full_name}"
        else:
            method = request.data.get("method")
            version = str(request.data.get("version", "")).strip()[:20]
            if method not in StudentGuardian.ConsentMethod.values or not version:
                return Response({"detail": "Give how consent was given and which privacy notice version.",
                                 "code": "invalid"}, status=400)
            StudentGuardian.objects.filter(pk=link.pk).update(
                consent_given_at=timezone.now(), consent_method=method, consent_version=version, consent_withdrawn_at=None)
            summary = f"Recorded {link.guardian}'s consent for {link.student.full_name} ({method}, notice {version})"
        record(request, "consent.changed", summary, area=PEOPLE, target=link)
        link.refresh_from_db()
        return Response(GuardianLinkSerializer(link, context=self.get_serializer_context()).data)


class EnrolmentSerializer(serializers.ModelSerializer):
    student = SchoolField(queryset=Student.objects.all())
    session = SchoolField(queryset=AcademicSession.objects.all())
    class_arm = SchoolField(queryset=ClassArm.objects.all())
    class_name = serializers.CharField(source="class_arm.__str__", read_only=True)

    class Meta:
        model = Enrolment
        fields = ["id", "student", "session", "class_arm", "class_name"]


class EnrolmentViewSet(SchoolViewSet):
    queryset = Enrolment.objects.select_related("class_arm__level", "student")
    serializer_class = EnrolmentSerializer
    read_capability = "students.view"
    write_capability = "students.manage"
    audit_area = PEOPLE

    def label(self, obj):
        return f"{obj.student.full_name} in {obj.class_arm}"
