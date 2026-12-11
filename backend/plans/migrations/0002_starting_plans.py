"""Starting packages. Placeholders: change names, prices and features in the
admin panel (Plans). Growth matches the School page's Plan and billing tab."""

from datetime import timedelta

from django.db import migrations
from django.utils import timezone

PLANS = [
    {"code": "starter", "name": "Starter", "price_per_student": 100_000, "student_limit": 150, "sms_per_term": 500,
     "order": 1, "features": ["messages"]},
    {"code": "growth", "name": "Growth", "price_per_student": 150_000, "student_limit": 500, "sms_per_term": 3_000,
     "order": 2, "features": ["approvals", "audit_log", "debtors_export", "messages", "online_payments",
                              "parent_portal", "workflows"]},
    {"code": "premium", "name": "Premium", "price_per_student": 200_000, "student_limit": None, "sms_per_term": 10_000,
     "order": 3, "features": ["ai_assistant", "approvals", "audit_log", "boardos", "debtors_export", "messages",
                              "online_payments", "parent_portal", "workflows"]},
]


def add_plans(apps, schema_editor):
    Plan = apps.get_model("plans", "Plan")
    Subscription = apps.get_model("plans", "Subscription")
    School = apps.get_model("schools", "School")
    for data in PLANS:
        Plan.objects.update_or_create(code=data["code"], defaults=data)
    # Schools made before packages existed start a Growth trial.
    growth = Plan.objects.get(code="growth")
    ends = timezone.localdate() + timedelta(days=30)
    for school in School.objects.filter(subscription__isnull=True):
        Subscription.objects.create(school=school, plan=growth, status="trial", trial_ends_on=ends)


class Migration(migrations.Migration):
    dependencies = [("plans", "0001_initial"), ("schools", "0002_school_last_invoice_number_and_more")]
    operations = [migrations.RunPython(add_plans, migrations.RunPython.noop)]
