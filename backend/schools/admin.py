from django.contrib import admin

from .models import Membership, School, SchoolConfig, SchoolRole


@admin.register(School)
class SchoolAdmin(admin.ModelAdmin):
    list_display = ("name", "subdomain", "id_code", "school_id", "state", "created_at")
    readonly_fields = ("school_id", "last_staff_number", "last_student_number", "last_guardian_number",
                       "last_invoice_number", "last_receipt_number")
    search_fields = ("name", "subdomain", "id_code", "school_id")
    list_filter = ("state",)


@admin.register(Membership)
class MembershipAdmin(admin.ModelAdmin):
    list_display = ("user", "school", "roles", "is_active")
    list_filter = ("school", "is_active")
    search_fields = ("user__email",)


@admin.register(SchoolConfig)
class SchoolConfigAdmin(admin.ModelAdmin):
    list_display = ("school", "register_late_after", "messages_from", "messages_until")


@admin.register(SchoolRole)
class SchoolRoleAdmin(admin.ModelAdmin):
    list_display = ("name", "key", "school", "builtin", "is_active")
    list_filter = ("school", "builtin", "is_active")
