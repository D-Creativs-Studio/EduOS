"""Each school's own roles: built-in ones switched on or off, renamed or
changed, and roles the school makes itself."""

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from audit.models import AuditEvent
from people.models import Staff
from schools.models import Membership, School
from schools.roles import capabilities_of, needs_two_step


class RoleTests(TestCase):
    def setUp(self):
        cache.clear()
        self.school = School.objects.create(name="Academia Elite School", subdomain="academia")
        self.other = School.objects.create(name="Bethel College", subdomain="bethel")
        self.owner = self.client_for(["proprietor"])

    def client_for(self, roles, school=None, two_step=True):
        school = school or self.school
        user = User.objects.create_user(f"u{User.objects.count()}@x.ng", "Long-pass-word-1")
        Membership.objects.create(user=user, school=school, roles=roles)
        if two_step:
            user.two_step_secret, user.two_step_enabled_at = "JBSWY3DPEHPK3PXP", user.date_joined
            user.save()
        api = APIClient(HTTP_X_SCHOOL=school.subdomain)
        api.force_login(user)
        return api

    def make_role(self, name, caps):
        r = self.owner.post("/api/roles", {"name": name, "capabilities": caps}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        return r.json()

    def test_list_and_only_the_proprietor_changes_roles(self):
        body = self.owner.get("/api/roles").json()
        keys = [r["key"] for r in body["roles"]]
        self.assertIn("hod", keys)
        self.assertTrue(all(r["active"] for r in body["roles"]))
        self.assertIn({"key": "fees.record_payment", "group": "Fees", "description": "Record payments",
                       "package_feature": None}, body["capabilities"])
        self.assertNotIn("results.own", [c["key"] for c in body["capabilities"]])
        principal = self.client_for(["principal"])
        self.assertEqual(principal.post("/api/roles", {"name": "X", "capabilities": []}, format="json").status_code, 403)
        self.assertEqual(principal.patch("/api/roles/hod", {"active": False}, format="json").status_code, 403)

    def test_a_schools_own_role(self):
        role = self.make_role("Exams officer", ["school.view", "results.view", "results.view_all", "results.publish"])
        self.assertEqual((role["key"], role["builtin"], role["two_step"]), ("exams-officer", False, False))
        self.assertEqual(self.make_role("Exams Officer 2", ["school.view"])["key"], "exams-officer-2")
        self.assertEqual(self.owner.post("/api/roles", {"name": "exams officer", "capabilities": []},
                                         format="json").status_code, 400)  # name taken
        self.assertEqual(self.owner.post("/api/roles", {"name": "Bad", "capabilities": ["fly"]}, format="json")
                         .status_code, 400)
        self.assertEqual(self.owner.post("/api/roles", {"name": "Bad", "capabilities": ["results.own"]}, format="json")
                         .status_code, 400)  # for parents only

        officer = self.client_for(["exams-officer"])
        self.assertEqual(officer.get("/api/results/template").status_code, 200)
        self.assertEqual(officer.get("/api/fees/debtors").status_code, 403)
        me = officer.get("/api/auth/me").json()
        self.assertEqual(me["role_names"], ["Exams officer"])
        self.assertIn("results.publish", me["capabilities"])
        # It's this school's role only.
        with self.assertRaises(Exception):
            Membership.objects.create(user=User.objects.create_user("z@x.ng", "Long-pass-word-1"),
                                      school=self.other, roles=["exams-officer"])

    def test_switching_a_built_in_role_off(self):
        hod = self.client_for(["hod"])
        self.assertEqual(hod.get("/api/results/template").status_code, 200)
        r = self.owner.patch("/api/roles/hod", {"active": False}, format="json")
        self.assertEqual((r.json()["active"], r.json()["members"]), (False, 1))
        self.assertEqual(hod.get("/api/results/template").status_code, 403)
        # It can't be given while off.
        staff = Staff.objects.create(school=self.school, first_name="A", surname="B", email="ab@x.ng",
                                     job_role=Staff.JobRole.HOD)
        r = self.owner.post(f"/api/staff/{staff.staff_id}/access", {"roles": ["hod"]}, format="json")
        self.assertEqual(r.status_code, 400)
        # The job's usual roles skip it.
        r = self.owner.post(f"/api/staff/{staff.staff_id}/access")
        self.assertEqual(r.json()["roles"], ["teacher"])
        self.owner.patch("/api/roles/hod", {"active": True}, format="json")
        self.assertEqual(hod.get("/api/results/template").status_code, 200)

    def test_renaming_and_changing_a_built_in_role(self):
        r = self.owner.patch("/api/roles/hod", {"name": "Head of section"}, format="json")
        self.assertEqual((r.json()["name"], r.json()["changed"]), ("Head of section", False))
        teacher = self.client_for(["teacher"])
        self.assertIn("attendance.take", teacher.get("/api/auth/me").json()["capabilities"])
        r = self.owner.patch("/api/roles/teacher", {"capabilities": ["school.view", "students.view"]}, format="json")
        self.assertTrue(r.json()["changed"])
        self.assertNotIn("attendance.take", teacher.get("/api/auth/me").json()["capabilities"])
        r = self.owner.patch("/api/roles/teacher", {"capabilities": None}, format="json")  # back to usual
        self.assertFalse(r.json()["changed"])
        self.assertIn("attendance.take", teacher.get("/api/auth/me").json()["capabilities"])
        self.assertTrue(AuditEvent.objects.filter(action="roles.changed",
                                                  summary__contains="renamed from Head of department").exists())

    def test_the_proprietor_role_is_safe(self):
        self.assertEqual(self.owner.patch("/api/roles/proprietor", {"active": False}, format="json").status_code, 400)
        self.assertEqual(self.owner.patch("/api/roles/proprietor", {"capabilities": ["school.view"]}, format="json")
                         .status_code, 400)
        self.assertEqual(self.owner.patch("/api/roles/proprietor", {"name": "Director"}, format="json").status_code, 200)
        self.assertEqual(self.owner.patch("/api/roles/parent", {"capabilities": ["school.view"]}, format="json")
                         .status_code, 400)
        self.assertEqual(self.owner.delete("/api/roles/hod").status_code, 400)  # switch off instead

    def test_money_roles_need_two_step(self):
        self.make_role("Cashier", ["school.view", "fees.view", "fees.record_payment"])
        self.assertTrue(needs_two_step(self.school, ["cashier"]))
        self.assertFalse(needs_two_step(self.school, ["teacher"]))
        cashier = self.client_for(["cashier"], two_step=False)
        self.assertEqual(cashier.get("/api/fees/debtors").json()["code"], "two_step_setup_required")

    def test_no_one_gives_more_than_they_have(self):
        self.make_role("Cashier", ["school.view", "fees.view", "fees.record_payment"])
        admin = self.client_for(["admin_officer"])  # can give logins, can't touch money
        staff = Staff.objects.create(school=self.school, first_name="A", surname="B", email="ab@x.ng")
        r = admin.post(f"/api/staff/{staff.staff_id}/access", {"roles": ["cashier"]}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("more than you can", r.json()["detail"])
        r = admin.post(f"/api/staff/{staff.staff_id}/access", {"roles": ["teacher"]}, format="json")
        self.assertEqual(r.status_code, 200, r.content)
        r = self.owner.post(f"/api/staff/{staff.staff_id}/access", {"roles": ["cashier"]}, format="json")
        self.assertEqual(r.json()["roles"], ["cashier"])  # asked-for roles replace theirs

    def test_deleting_a_role(self):
        self.make_role("Exams officer", ["school.view"])
        self.client_for(["exams-officer"])
        r = self.owner.delete("/api/roles/exams-officer")
        self.assertEqual(r.status_code, 400)
        for m in Membership.objects.filter(school=self.school):
            if "exams-officer" in m.roles:
                m.delete()
        self.assertEqual(self.owner.delete("/api/roles/exams-officer").status_code, 204)
        self.assertEqual(capabilities_of(self.school, ["exams-officer"]), set())
