from datetime import timedelta

from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User
from people.models import Student
from plans.access import has_feature
from plans.models import Plan, Subscription
from schools.models import Membership, School


class PlanTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(name="Academia Elite School", subdomain="academia")
        self.sub = self.school.subscription

    def client_for(self, *roles):
        user = User.objects.create_user(f"{roles[0]}-{User.objects.count()}@x.ng", "Long-pass-word-1")
        Membership.objects.create(user=user, school=self.school, roles=list(roles))
        user.two_step_secret, user.two_step_enabled_at = "JBSWY3DPEHPK3PXP", user.date_joined
        user.save()
        api = APIClient(HTTP_X_SCHOOL="academia")
        api.force_login(user)
        return api

    def move_to(self, code, **extra):
        Subscription.objects.filter(pk=self.sub.pk).update(plan=Plan.objects.get(code=code), **extra)

    def test_new_school_starts_a_growth_trial(self):
        self.assertEqual((self.sub.plan.code, self.sub.status), ("growth", "trial"))
        self.assertEqual(self.sub.trial_ends_on, timezone.localdate() + timedelta(days=30))
        self.assertTrue(self.sub.is_active)
        self.assertTrue(has_feature(self.school, "workflows"))
        self.assertFalse(has_feature(self.school, "boardos"))

    def test_feature_outside_the_package(self):
        api = self.client_for("proprietor")
        self.assertEqual(api.get("/api/audit").status_code, 200)
        self.move_to("starter")
        r = api.get("/api/audit")
        self.assertEqual((r.status_code, r.json()["code"]), (403, "upgrade_required"))
        self.assertIn("Growth, Premium", r.json()["detail"])
        # Everyday work isn't affected.
        self.assertEqual(api.get("/api/students").status_code, 200)

    def test_student_limit(self):
        Plan.objects.filter(code="growth").update(student_limit=2)
        api = self.client_for("admin_officer")
        for name in ("Amaka", "Ebuka"):
            self.assertEqual(api.post("/api/students", {"first_name": name, "surname": "Okeke"}, format="json").status_code, 201)
        r = api.post("/api/students", {"first_name": "Ada", "surname": "Obi"}, format="json")
        self.assertEqual((r.status_code, r.json()["code"]), (403, "student_limit"))
        # Withdrawn students don't count.
        first = Student.objects.first()
        api.patch(f"/api/students/{first.pk}", {"status": "withdrawn"}, format="json")
        self.assertEqual(api.post("/api/students", {"first_name": "Ada", "surname": "Obi"}, format="json").status_code, 201)
        r = api.patch(f"/api/students/{first.pk}", {"status": "active"}, format="json")
        self.assertEqual(r.json()["code"], "student_limit")

    def test_ended_package_is_read_only(self):
        api = self.client_for("admin_officer")
        Subscription.objects.filter(pk=self.sub.pk).update(trial_ends_on=timezone.localdate() - timedelta(days=1))
        self.assertEqual(api.get("/api/students").status_code, 200)  # can still read and export
        r = api.post("/api/students", {"first_name": "A", "surname": "B"}, format="json")
        self.assertEqual((r.status_code, r.json()["code"]), (403, "subscription_inactive"))

    def test_grace_period_after_payment_is_due(self):
        today = timezone.localdate()
        self.move_to("growth", status="active", paid_until=today - timedelta(days=10))
        self.sub.refresh_from_db()
        self.assertTrue(self.sub.is_active)   # within 14 days' grace
        Subscription.objects.filter(pk=self.sub.pk).update(paid_until=today - timedelta(days=15))
        self.sub.refresh_from_db()
        self.assertFalse(self.sub.is_active)

    def test_me_and_plan_endpoints(self):
        api = self.client_for("teacher")
        me = api.get("/api/auth/me").json()
        self.assertEqual((me["plan"]["plan"], me["plan"]["student_limit"]), ("growth", 500))
        body = api.get("/api/plan").json()
        self.assertEqual([p["code"] for p in body["plans"]], ["starter", "growth", "premium"])

    def test_unknown_features_are_refused(self):
        with self.assertRaises(ValidationError):
            Plan.objects.create(code="x", name="X", price_per_student=1, features=["teleport"])

    @override_settings(EDUOS_DEFAULT_PLAN="starter", EDUOS_TRIAL_DAYS=14)
    def test_default_plan_setting(self):
        other = School.objects.create(name="Bethel College", subdomain="bethel")
        self.assertEqual(other.subscription.plan.code, "starter")
