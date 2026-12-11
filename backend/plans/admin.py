from django.contrib import admin

from fees.money import naira

from .models import Plan, Subscription


@admin.register(Plan)
class PlanAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "price", "student_limit", "sms_per_term", "features", "is_public", "order")

    @admin.display(description="Per student per term")
    def price(self, obj):
        return naira(obj.price_per_student)


@admin.register(Subscription)
class SubscriptionAdmin(admin.ModelAdmin):
    list_display = ("school", "plan", "status", "trial_ends_on", "paid_until", "is_active")
    list_filter = ("plan", "status")
    search_fields = ("school__name", "school__subdomain")

    @admin.display(boolean=True, description="Can make changes")
    def is_active(self, obj):
        return obj.is_active
