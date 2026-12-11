"""Checks used by the permissions and by features that sit behind a package."""

from django.core.exceptions import ObjectDoesNotExist

from .features import CAPABILITY_FEATURES, FEATURES
from .models import Plan, Subscription


def subscription_for(school) -> Subscription | None:
    if school is None:
        return None
    try:
        return school.subscription
    except ObjectDoesNotExist:
        return None


def has_feature(school, key: str) -> bool:
    if key not in FEATURES:
        raise KeyError(f"Unknown feature: {key}")
    sub = subscription_for(school)
    return sub is not None and sub.has_feature(key)


def plans_with(key: str) -> list[str]:
    return [p.name for p in Plan.objects.filter(is_public=True) if key in p.features]


def block_reason(school, capability: str, writing: bool) -> tuple[str, str] | None:
    """(code, message) if the school's package stops this, else None."""
    sub = subscription_for(school)
    if sub is None:
        return "no_subscription", "This school has no EduOS package. Please contact EduOS."
    feature = CAPABILITY_FEATURES.get(capability)
    if feature is not None and not sub.has_feature(feature):
        names = plans_with(feature)
        upgrade = f" It comes with {', '.join(names)}." if names else ""
        return "upgrade_required", f"{FEATURES[feature]} isn't in your {sub.plan.name} package.{upgrade}"
    if writing and not sub.is_active:
        return "subscription_inactive", ("Your EduOS package has ended, so the school is read-only. "
                                         "You can still view and export everything. Renew to make changes.")
    return None


class LimitReached(Exception):
    pass


def check_student_limit(school, adding: int = 1) -> None:
    from people.models import Student

    sub = subscription_for(school)
    if sub is None or sub.plan.student_limit is None:
        return
    count = Student.objects.filter(school=school, status=Student.Status.ACTIVE).count()
    if count + adding > sub.plan.student_limit:
        raise LimitReached(f"Your {sub.plan.name} package allows {sub.plan.student_limit} students, "
                           f"and the school has {count}. Upgrade to add more.")


def summary(school) -> dict | None:
    from people.models import Student

    sub = subscription_for(school)
    if sub is None:
        return None
    return {
        "plan": sub.plan.code,
        "plan_name": sub.plan.name,
        "status": sub.status,
        "is_active": sub.is_active,
        "trial_ends_on": sub.trial_ends_on,
        "paid_until": sub.paid_until,
        "features": sub.plan.features,
        "student_limit": sub.plan.student_limit,
        "students": Student.objects.filter(school=school, status=Student.Status.ACTIVE).count(),
        "sms_per_term": sub.plan.sms_per_term,
        "sms_used_this_term": sub.sms_used_this_term,
        "price_per_student": sub.plan.price_per_student,
    }
