from django.contrib import admin

from .models import Enrolment, Guardian, Staff, Student, StudentGuardian


@admin.register(Staff)
class StaffAdmin(admin.ModelAdmin):
    list_display = ("full_name", "staff_id", "job_role", "status", "school")
    list_filter = ("school", "job_role", "status")
    search_fields = ("first_name", "surname", "staff_id", "email", "phone")
    readonly_fields = ("staff_id",)


class GuardianLinkInline(admin.TabularInline):
    model = StudentGuardian
    extra = 0
    fields = ("school", "guardian", "relationship", "is_primary", "pays_fees", "consent_given_at")


class EnrolmentInline(admin.TabularInline):
    model = Enrolment
    extra = 0
    fields = ("school", "session", "class_arm")


@admin.register(Student)
class StudentAdmin(admin.ModelAdmin):
    list_display = ("full_name", "admission_number", "status", "school")
    list_filter = ("school", "status")
    search_fields = ("first_name", "surname", "admission_number")
    inlines = [GuardianLinkInline, EnrolmentInline]


@admin.register(Guardian)
class GuardianAdmin(admin.ModelAdmin):
    list_display = ("full_name", "parent_id", "phone", "email", "school")
    readonly_fields = ("parent_id",)
    list_filter = ("school",)
    search_fields = ("full_name", "parent_id", "phone", "email")
