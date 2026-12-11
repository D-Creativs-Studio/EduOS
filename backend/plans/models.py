"""
Subscription packages: what a school pays EduOS for, and what it unlocks.

  Plan          a package (Starter, Growth, ...): price per student per term,
                student limit, SMS allowance and features. Edited in the
                admin panel, so prices and contents change without code.
  Subscription  each school's current package and its status. Every new
                school starts on a trial of the default package.
"""

from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from .features import FEATURES


class Plan(models.Model):
    code = models.SlugField(unique=True, help_text="e.g. growth. Used in code and links; don't change it.")
    name = models.CharField(max_length=60)
    price_per_student = models.BigIntegerField(help_text="Per student per term, in kobo (₦1,500 = 150000).")
    student_limit = models.PositiveIntegerField(null=True, blank=True, help_text="Blank for no limit.")
    sms_per_term = models.PositiveIntegerField(default=0)
    features = models.JSONField(default=list, blank=True, help_text=f"Any of: {', '.join(FEATURES)}")
    is_public = models.BooleanField(default=True, help_text="Shown to schools as a choice.")
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "price_per_student"]

    def __str__(self) -> str:
        return self.name

    def clean(self):
        unknown = set(self.features) - set(FEATURES)
        if not isinstance(self.features, list) or unknown:
            raise ValidationError({"features": f"Unknown features: {', '.join(sorted(unknown))}"})

    def save(self, *args, **kwargs):
        self.clean()
        self.features = sorted(set(self.features))
        super().save(*args, **kwargs)


class Subscription(models.Model):
    class Status(models.TextChoices):
        TRIAL = "trial", "Free trial"
        ACTIVE = "active", "Active"
        PAST_DUE = "past_due", "Payment overdue"
        CANCELLED = "cancelled", "Cancelled"

    school = models.OneToOneField("schools.School", on_delete=models.CASCADE, related_name="subscription")
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT, related_name="subscriptions")
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.TRIAL)
    trial_ends_on = models.DateField(null=True, blank=True)
    paid_until = models.DateField(null=True, blank=True, help_text="End of the term the school has paid for.")
    # Payment overdue: a few days' grace before the school becomes read-only.
    grace_days = models.PositiveSmallIntegerField(default=14)
    sms_used_this_term = models.PositiveIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.school}: {self.plan} ({self.get_status_display()})"

    @property
    def is_active(self) -> bool:
        """Active means the school can change things. When not active it can
        still read and export its data, but not add or change records."""
        today = timezone.localdate()
        if self.status == self.Status.TRIAL:
            return self.trial_ends_on is None or today <= self.trial_ends_on
        if self.status == self.Status.ACTIVE:
            return self.paid_until is None or today <= self.paid_until + timedelta(days=self.grace_days)
        if self.status == self.Status.PAST_DUE:
            return self.paid_until is not None and today <= self.paid_until + timedelta(days=self.grace_days)
        return False

    def has_feature(self, key: str) -> bool:
        return key in self.plan.features

    @classmethod
    def start_trial(cls, school) -> "Subscription | None":
        plan = Plan.objects.filter(code=settings.EDUOS_DEFAULT_PLAN).first()
        if plan is None:
            return None
        return cls.objects.create(school=school, plan=plan, status=cls.Status.TRIAL,
                                  trial_ends_on=timezone.localdate() + timedelta(days=settings.EDUOS_TRIAL_DAYS))
