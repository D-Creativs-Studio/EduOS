import re
import time

from django.core import mail
from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from accounts import totp
from accounts.models import RecoveryCode, User
from audit.models import AuditEvent
from people.models import Staff
from schools.models import Membership, School

PW = "Correct-Horse-42"


def now_code(user: User, ahead: int = 0) -> str:
    return totp.code_at(user.two_step_secret, int(time.time() // 30) + ahead)


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.school = School.objects.create(name="Academia Elite School", subdomain="academia")
        self.other = School.objects.create(name="Bethel College", subdomain="bethel")
        self.client = APIClient(HTTP_X_SCHOOL="academia")

    def person(self, email, roles, school=None, two_step=False, **extra):
        user = User.objects.create_user(email, PW, **extra)
        Membership.objects.create(user=user, school=school or self.school, roles=roles)
        if two_step:
            user.two_step_secret = totp.new_secret()
            user.two_step_enabled_at = user.date_joined
            user.save()
        return user

    def sign_in(self, email, password=PW):
        return self.client.post("/api/auth/sign-in", {"email": email, "password": password}, format="json")


class SignInTests(Base):
    def test_sign_in_and_me(self):
        self.person("teacher@academia.ng", ["teacher"])
        r = self.sign_in("Teacher@Academia.ng ")
        self.assertEqual(r.status_code, 200, r.content)
        body = r.json()
        self.assertEqual((body["school"], body["roles"]), ("academia", ["teacher"]))
        self.assertIn("attendance.take", body["capabilities"])
        self.assertNotIn("fees.view", body["capabilities"])
        self.assertEqual(self.client.get("/api/auth/me").json()["email"], "teacher@academia.ng")
        self.assertTrue(AuditEvent.objects.filter(action="auth.sign_in", school=self.school).exists())

    def test_wrong_password_then_locked(self):
        self.person("teacher@academia.ng", ["teacher"])
        r = self.sign_in("teacher@academia.ng", "nope")
        self.assertEqual((r.status_code, r.json()["code"]), (400, "wrong_password"))
        for _ in range(7):
            self.sign_in("teacher@academia.ng", "nope")
        r = self.sign_in("teacher@academia.ng")  # right password, but locked now
        self.assertEqual(r.status_code, 429)
        self.assertEqual(AuditEvent.objects.filter(action="auth.sign_in_failed").count(), 8)

    def test_unknown_email_looks_the_same(self):
        r = self.sign_in("nobody@academia.ng")
        self.assertEqual((r.status_code, r.json()["code"]), (400, "wrong_password"))

    def test_sign_in_needs_csrf_token(self):
        self.person("teacher@academia.ng", ["teacher"])
        strict = APIClient(enforce_csrf_checks=True)
        r = strict.post("/api/auth/sign-in", {"email": "teacher@academia.ng", "password": PW}, format="json")
        self.assertEqual(r.status_code, 403)
        strict.get("/api/auth/csrf")
        token = strict.cookies["csrftoken"].value
        r = strict.post("/api/auth/sign-in", {"email": "teacher@academia.ng", "password": PW}, format="json",
                        HTTP_X_CSRFTOKEN=token)
        self.assertEqual(r.status_code, 200)

    def test_sign_out(self):
        self.person("teacher@academia.ng", ["teacher"])
        self.sign_in("teacher@academia.ng")
        self.client.post("/api/auth/sign-out")
        self.assertEqual(self.client.get("/api/auth/me").status_code, 403)


class TwoStepTests(Base):
    def test_setup_then_sign_in_with_code(self):
        user = self.person("owner@academia.ng", ["proprietor"])
        self.sign_in("owner@academia.ng")
        # A proprietor without two-step can't open school data yet.
        r = self.client.get("/api/school")
        self.assertEqual(r.json()["code"], "two_step_setup_required")

        secret = self.client.post("/api/auth/two-step/setup").json()["secret"]
        r = self.client.post("/api/auth/two-step/confirm", {"code": "000000"}, format="json")
        self.assertEqual(r.json()["code"], "wrong_code")
        code = totp.code_at(secret, int(time.time() // 30))
        r = self.client.post("/api/auth/two-step/confirm", {"code": code}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        codes = r.json()["recovery_codes"]
        self.assertEqual(len(codes), 10)
        self.assertEqual(self.client.get("/api/school").status_code, 200)

        # Next time: password, then a code.
        self.client.post("/api/auth/sign-out")
        r = self.sign_in("owner@academia.ng")
        self.assertEqual(r.json(), {"step": "two_step"})
        self.assertEqual(self.client.get("/api/auth/me").status_code, 403)  # not signed in yet
        user.refresh_from_db()
        used = now_code(user, 1)
        r = self.client.post("/api/auth/two-step", {"code": used}, format="json")
        self.assertEqual(r.status_code, 200, r.content)

        # The same code can't be used again.
        self.client.post("/api/auth/sign-out")
        self.sign_in("owner@academia.ng")
        r = self.client.post("/api/auth/two-step", {"code": used}, format="json")
        self.assertEqual(r.json()["code"], "wrong_code")

        # A recovery code works once.
        r = self.client.post("/api/auth/two-step", {"code": codes[0].upper()}, format="json")
        self.assertEqual(r.status_code, 200)
        self.client.post("/api/auth/sign-out")
        self.sign_in("owner@academia.ng")
        r = self.client.post("/api/auth/two-step", {"code": codes[0]}, format="json")
        self.assertEqual(r.json()["code"], "wrong_code")

    def test_too_many_wrong_codes(self):
        self.person("owner@academia.ng", ["proprietor"], two_step=True)
        self.sign_in("owner@academia.ng")
        for _ in range(4):
            self.assertEqual(self.client.post("/api/auth/two-step", {"code": "000000"}, format="json").json()["code"], "wrong_code")
        r = self.client.post("/api/auth/two-step", {"code": "000000"}, format="json")
        self.assertEqual(r.json()["code"], "sign_in_again")

    def test_code_without_password_step(self):
        user = self.person("owner@academia.ng", ["proprietor"], two_step=True)
        r = self.client.post("/api/auth/two-step", {"code": now_code(user)}, format="json")
        self.assertEqual(r.json()["code"], "sign_in_again")

    def test_recovery_codes_replace_old_ones(self):
        user = self.person("owner@academia.ng", ["proprietor"])
        old = RecoveryCode.replace_for(user)
        new = RecoveryCode.replace_for(user)
        self.assertFalse(RecoveryCode.use(user, old[0]))
        self.assertTrue(RecoveryCode.use(user, new[0]))


class PermissionTests(Base):
    def test_role_table(self):
        self.person("teacher@academia.ng", ["teacher"])
        self.sign_in("teacher@academia.ng")
        self.assertEqual(self.client.get("/api/school").status_code, 200)
        r = self.client.get("/api/audit")
        self.assertEqual((r.status_code, r.json()["code"]), (403, "not_allowed"))

    def test_proprietor_reads_audit(self):
        owner = self.person("owner@academia.ng", ["proprietor"], two_step=True)
        self.client.force_login(owner)
        r = self.client.get("/api/audit")
        self.assertEqual(r.status_code, 200)

    def test_other_school_is_closed(self):
        self.person("teacher@academia.ng", ["teacher"])
        self.sign_in("teacher@academia.ng")
        r = self.client.get("/api/school", HTTP_X_SCHOOL="bethel")
        self.assertEqual((r.status_code, r.json()["code"]), (403, "not_a_member"))

    def test_signed_out_is_refused(self):
        self.assertEqual(self.client.get("/api/school").status_code, 403)
        self.assertEqual(self.client.get("/api/school/public").json()["name"], "Academia Elite School")


class StaffAccessTests(Base):
    def test_new_staff_login(self):
        owner = self.person("owner@academia.ng", ["proprietor"], two_step=True)
        staff = Staff.objects.create(school=self.school, first_name="Ada", surname="Nwankwo",
                                     email="Bursar@Academia.ng", job_role=Staff.JobRole.BURSAR)
        self.client.force_login(owner)
        r = self.client.post(f"/api/staff/{staff.staff_id.lower()}/access")
        self.assertEqual(r.status_code, 200, r.content)
        body = r.json()
        self.assertEqual((body["email"], body["roles"]), ("bursar@academia.ng", ["bursar"]))
        password = body["one_time_password"]
        self.assertRegex(password, r"^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$")

        # The bursar signs in with it, must change it, and is a senior role.
        self.client.post("/api/auth/sign-out")
        r = self.sign_in("bursar@academia.ng", password)
        self.assertTrue(r.json()["must_change_password"])
        staff.refresh_from_db()
        self.assertEqual(staff.status, Staff.Status.ACTIVE)
        self.assertEqual(self.client.get("/api/school").json()["code"], "password_change_required")
        r = self.client.post("/api/auth/password", {"current_password": password, "new_password": "short"}, format="json")
        self.assertEqual(r.json()["code"], "weak_password")
        r = self.client.post("/api/auth/password", {"current_password": password, "new_password": "Nkem-Ledger-2026"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.client.get("/api/school").json()["code"], "two_step_setup_required")

        # A bursar can't give logins.
        r = self.client.post(f"/api/staff/{staff.staff_id}/access")
        self.assertEqual(r.status_code, 403)

    def test_existing_account_keeps_password(self):
        owner = self.person("owner@academia.ng", ["proprietor"], two_step=True)
        # Already a parent at another school.
        self.person("ada@mail.ng", ["parent"], school=self.other)
        staff = Staff.objects.create(school=self.school, first_name="Ada", surname="Obi", email="ada@mail.ng")
        self.client.force_login(owner)
        body = self.client.post(f"/api/staff/{staff.staff_id}/access").json()
        self.assertIsNone(body["one_time_password"])
        self.assertEqual(Membership.objects.get(user__email="ada@mail.ng", school=self.school).roles, ["teacher"])

    def test_remove_access(self):
        owner = self.person("owner@academia.ng", ["proprietor"], two_step=True)
        teacher = self.person("t@academia.ng", ["teacher"])
        staff = Staff.objects.create(school=self.school, first_name="T", surname="Eze", email="t@academia.ng", user=teacher)
        self.client.force_login(owner)
        self.assertEqual(self.client.delete(f"/api/staff/{staff.staff_id}/access").status_code, 204)
        self.client.force_login(teacher)
        self.assertEqual(self.client.get("/api/school").json()["code"], "not_a_member")

    def test_no_email_no_access(self):
        owner = self.person("owner@academia.ng", ["proprietor"], two_step=True)
        staff = Staff.objects.create(school=self.school, first_name="No", surname="Email")
        self.client.force_login(owner)
        r = self.client.post(f"/api/staff/{staff.staff_id}/access")
        self.assertEqual(r.json()["code"], "cannot_give_access")

    def test_other_schools_staff_not_found(self):
        owner = self.person("owner@academia.ng", ["proprietor"], two_step=True)
        theirs = Staff.objects.create(school=self.other, first_name="B", surname="C", email="b@bethel.ng")
        self.client.force_login(owner)
        self.assertEqual(self.client.post(f"/api/staff/{theirs.staff_id}/access").status_code, 404)


class PasswordResetTests(Base):
    def test_reset_by_email(self):
        self.person("teacher@academia.ng", ["teacher"])
        same = {"detail": "If that email has an account, a reset link is on its way."}
        self.assertEqual(self.client.post("/api/auth/password-reset", {"email": "nobody@x.ng"}, format="json").json(), same)
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(self.client.post("/api/auth/password-reset", {"email": "teacher@academia.ng"}, format="json").json(), same)
        self.assertEqual(len(mail.outbox), 1)
        uid, token = re.search(r"uid=([^&\s]+)&token=(\S+)", mail.outbox[0].body).groups()

        r = self.client.post("/api/auth/password-reset/confirm",
                             {"uid": uid, "token": token, "new_password": "Brand-New-Pass-9"}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(self.sign_in("teacher@academia.ng", "Brand-New-Pass-9").status_code, 200)
        # The link works once.
        r = self.client.post("/api/auth/password-reset/confirm",
                             {"uid": uid, "token": token, "new_password": "Another-Pass-77"}, format="json")
        self.assertEqual(r.json()["code"], "bad_link")
