from django.contrib import admin

from .models import Allocation, FeeItem, FeeRate, Invoice, InvoiceLine, Payment, PaystackCharge, PaystackEvent
from .money import naira


@admin.register(FeeItem)
class FeeItemAdmin(admin.ModelAdmin):
    list_display = ("name", "school", "is_optional", "is_active")
    list_filter = ("school", "is_active")


@admin.register(FeeRate)
class FeeRateAdmin(admin.ModelAdmin):
    list_display = ("fee_item", "term", "scope", "naira_amount", "school")
    list_filter = ("school", "term")

    @admin.display(description="Amount")
    def naira_amount(self, obj):
        return naira(obj.amount)


class LineInline(admin.TabularInline):
    model = InvoiceLine
    extra = 0
    fields = ("kind", "description", "amount", "approved_at", "reason")
    readonly_fields = fields
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False


class ReadOnly(admin.ModelAdmin):
    """Money changes go through the fees services so the rules and the audit
    log always apply; the admin only shows them."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Invoice)
class InvoiceAdmin(ReadOnly):
    list_display = ("number", "student", "term", "payer", "status", "due_on")
    list_filter = ("school", "status", "term")
    search_fields = ("number", "student__first_name", "student__surname")
    inlines = [LineInline]


@admin.register(Payment)
class PaymentAdmin(ReadOnly):
    list_display = ("receipt_number", "payer", "naira_amount", "method", "status", "paid_at")
    list_filter = ("school", "method", "status")
    search_fields = ("receipt_number", "reference", "payer__full_name")

    @admin.display(description="Amount")
    def naira_amount(self, obj):
        return naira(obj.amount)


@admin.register(Allocation)
class AllocationAdmin(ReadOnly):
    list_display = ("payment", "invoice", "amount")
    list_filter = ("school",)


@admin.register(PaystackCharge)
class PaystackChargeAdmin(ReadOnly):
    list_display = ("reference", "school", "invoice", "amount", "status", "problem", "created_at")
    list_filter = ("status", "school")
    search_fields = ("reference", "invoice__number")


@admin.register(PaystackEvent)
class PaystackEventAdmin(ReadOnly):
    list_display = ("received_at", "event", "reference", "outcome")
    search_fields = ("reference",)
