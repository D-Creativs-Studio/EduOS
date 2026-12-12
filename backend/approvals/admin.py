from django.contrib import admin

from .models import Approval, ApprovalChain, ApprovalDecision


@admin.register(ApprovalChain)
class ChainAdmin(admin.ModelAdmin):
    list_display = ("kind", "school", "remind_after_days")
    list_filter = ("kind",)


class DecisionInline(admin.TabularInline):
    model = ApprovalDecision
    extra = 0
    can_delete = False
    readonly_fields = ("step", "step_label", "action", "reason", "decided_by_name", "decided_as", "decided_at")
    exclude = ("decided_by", "school")

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Approval)
class ApprovalAdmin(admin.ModelAdmin):
    list_display = ("title", "kind", "status", "step", "requested_at", "school")
    list_filter = ("school", "kind", "status")
    readonly_fields = ("content_type", "object_id", "steps", "requested_by", "requested_at", "finished_at")
    inlines = [DecisionInline]
