"""The API as the frontend will use it: each role, each school, end to end."""

from datetime import date

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from academics.models import AcademicSession, ClassArm, Level, Term
from accounts.models import User
from audit.models import AuditEvent
from fees.models import FeeItem, FeeRate
from fees.money import kobo
from people.models import Enrolment, Guardian, Staff, Student, StudentGuardian
from schools.models import Membership, School


class ApiBase(TestCase):
    def setUp(self):
        cache.clear()
        s = self.school = School.objects.create(name="Academia Elite School", subdomain="academia")
        self.session = AcademicSession.objects.create(school=s, name="2026/2027", starts_on=date(2026, 9, 1), ends_on=date(2027, 7, 31))
        self.term = Term.objects.create(school=s, session=self.session, number=1, fees_due_on=date(2026, 10, 15), is_current=True)
        self.jss1 = Level.objects.create(school=s, name="JSS1", order=1)
        self.jss1a = ClassArm.objects.create(school=s, level=self.jss1, name="A")
        self.other = School.objects.create(name="Bethel College", subdomain="bethel")
        self.other_level = Level.objects.create(school=self.other, name="JSS1", order=1)
        self.other_arm = ClassArm.objects.create(school=self.other, level=self.other_level, name="A")

    def as_role(self, *roles, school=None):
        user = User.objects.create_user(f"{'-'.join(roles)}-{User.objects.count()}@x.ng", "Long-pass-word-1")
        Membership.objects.create(user=user, school=school or self.school, roles=list(roles))
        user.two_step_secret, user.two_step_enabled_at = "JBSWY3DPEHPK3PXP", user.date_joined  # senior roles need it
        user.save()
        client = APIClient(HTTP_X_SCHOOL=(school or self.school).subdomain)
        client.force_login(user)
        return client


class PeopleApiTests(ApiBase):
    def test_admin_officer_adds_a_student_in_a_class(self):
        api = self.as_role("admin_officer")
        r = api.post("/api/students", {"first_name": "Amaka", "surname": "Okeke", "class_arm": self.jss1a.pk}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["admission_number"], "AES-STU-0001")
        self.assertEqual(r.json()["current_class"], {"id": self.jss1a.pk, "name": "JSS1 A"})
        self.assertTrue(AuditEvent.objects.filter(action="student.added", summary__contains="Amaka Okeke").exists())
        listed = api.get(f"/api/students?class_arm={self.jss1a.pk}").json()
        self.assertEqual(listed["count"], 1)
        self.assertEqual(api.get("/api/class-arms").json()["results"][0]["students"], 1)

    def test_teacher_reads_but_cannot_change(self):
        api = self.as_role("teacher")
        self.assertEqual(api.get("/api/students").status_code, 200)
        r = api.post("/api/students", {"first_name": "A", "surname": "B"}, format="json")
        self.assertEqual((r.status_code, r.json()["code"]), (403, "not_allowed"))
        self.assertEqual(api.get("/api/fees/debtors").status_code, 403)

    def test_another_schools_ids_dont_exist(self):
        api = self.as_role("admin_officer")
        r = api.post("/api/students", {"first_name": "A", "surname": "B", "class_arm": self.other_arm.pk}, format="json")
        self.assertEqual(r.status_code, 400)
        self.assertIn("class_arm", r.json())
        theirs = Student.objects.create(school=self.other, first_name="Bisi", surname="Ola")
        self.assertEqual(api.get(f"/api/students/{theirs.pk}").status_code, 404)
        self.assertEqual(api.patch(f"/api/students/{theirs.pk}", {"surname": "X"}, format="json").status_code, 404)
        self.assertEqual(api.get("/api/students").json()["count"], 0)

    def test_students_and_staff_cant_be_deleted(self):
        api = self.as_role("proprietor")
        st = Student.objects.create(school=self.school, first_name="A", surname="B")
        self.assertEqual(api.delete(f"/api/students/{st.pk}").status_code, 405)

    def test_in_use_and_clashes_are_clear(self):
        api = self.as_role("principal")
        Enrolment.objects.create(school=self.school, student=Student.objects.create(school=self.school, first_name="A", surname="B"),
                                 session=self.session, class_arm=self.jss1a)
        r = api.delete(f"/api/levels/{self.jss1.pk}")
        self.assertEqual((r.status_code, r.json()["code"]), (400, "in_use"))
        r = api.post("/api/levels", {"name": "JSS1", "order": 9}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_salary_details_only_for_proprietor_and_bursar(self):
        Staff.objects.create(school=self.school, first_name="Ike", surname="Ibe", account_number="0123456789")
        principal = self.as_role("principal").get("/api/staff").json()["results"][0]
        bursar = self.as_role("bursar").get("/api/staff").json()["results"][0]
        self.assertNotIn("account_number", principal)
        self.assertEqual(bursar["account_number"], "0123456789")

    def test_staff_who_leave_lose_access(self):
        api = self.as_role("proprietor")
        teacher = User.objects.create_user("t@x.ng", "Long-pass-word-1")
        Membership.objects.create(user=teacher, school=self.school, roles=["teacher"])
        staff = Staff.objects.create(school=self.school, first_name="T", surname="E", user=teacher)
        r = api.patch(f"/api/staff/{staff.pk}", {"status": "left"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertFalse(Membership.objects.get(user=teacher).is_active)

    def test_consent(self):
        api = self.as_role("admin_officer")
        st = Student.objects.create(school=self.school, first_name="A", surname="B")
        g = Guardian.objects.create(school=self.school, full_name="Chioma Okeke")
        link = api.post("/api/guardian-links", {"student": st.pk, "guardian": g.pk, "relationship": "mother",
                                                "is_primary": True}, format="json").json()
        self.assertFalse(link["has_consent"])
        r = api.post(f"/api/guardian-links/{link['id']}/consent", {"method": "paper", "version": "2026-1"}, format="json")
        self.assertTrue(r.json()["has_consent"])
        r = api.delete(f"/api/guardian-links/{link['id']}/consent")
        self.assertFalse(r.json()["has_consent"])
        self.assertEqual(AuditEvent.objects.filter(action="consent.changed").count(), 2)

    def test_make_term_current(self):
        api = self.as_role("principal")
        t2 = Term.objects.create(school=self.school, session=self.session, number=2)
        self.assertTrue(api.post(f"/api/terms/{t2.pk}/make-current").json()["is_current"])
        self.term.refresh_from_db()
        self.assertFalse(self.term.is_current)


class FeesApiTests(ApiBase):
    def setUp(self):
        super().setUp()
        self.bursar = self.as_role("bursar")
        self.owner = self.as_role("proprietor")
        self.mum = Guardian.objects.create(school=self.school, full_name="Ngozi Eze", phone="08095550133")
        self.kid = Student.objects.create(school=self.school, first_name="Obinna", surname="Eze")
        Enrolment.objects.create(school=self.school, student=self.kid, session=self.session, class_arm=self.jss1a)
        StudentGuardian.objects.create(school=self.school, student=self.kid, guardian=self.mum, relationship="mother", is_primary=True)

    def set_prices(self):
        item = self.bursar.post("/api/fees/items", {"name": "Tuition"}, format="json").json()
        r = self.bursar.post("/api/fees/rates", {"term": self.term.pk, "fee_item": item["id"], "level": self.jss1.pk,
                                                 "amount": kobo(120_000)}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["scope"], "JSS1")
        return item

    def test_bill_pay_and_debtors(self):
        self.set_prices()
        self.assertEqual(self.bursar.post("/api/fees/bill-term", {}, format="json").json()["billed"], 1)

        debt = self.bursar.get("/api/fees/debtors").json()
        self.assertEqual((debt["families_owing"], debt["total_owing"]), (1, kobo(120_000)))
        self.assertEqual(debt["debtors"][0]["family"], "Eze family")

        r = self.bursar.post("/api/fees/payments", {"payer": self.mum.pk, "amount": kobo(85_000), "method": "transfer",
                                                    "reference": "TRF-1"}, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        body = r.json()
        self.assertEqual((body["receipt_number"], body["family_owes"]), ("AES-RCT-00001", kobo(35_000)))
        # Sent twice (a double tap): same receipt, no second payment.
        again = self.bursar.post("/api/fees/payments", {"payer": self.mum.pk, "amount": kobo(85_000), "method": "transfer",
                                                        "reference": "TRF-1"}, format="json")
        self.assertEqual((again.status_code, again.json()["already_recorded"]), (200, True))

        fam = self.bursar.get(f"/api/fees/families/{self.mum.pk}").json()
        self.assertEqual((fam["owes"], len(fam["payments"]), fam["invoices"][0]["balance"]), (kobo(35_000), 1, kobo(35_000)))

        r = self.bursar.post(f"/api/fees/payments/{body['id']}/reverse", {"reason": "Bounced"}, format="json")
        self.assertEqual(r.json()["status"], "reversed")
        self.assertEqual(self.bursar.get("/api/fees/debtors").json()["total_owing"], kobo(120_000))

    def test_payment_rules(self):
        self.set_prices()
        self.bursar.post("/api/fees/bill-term", {}, format="json")
        r = self.bursar.post("/api/fees/payments", {"payer": self.mum.pk, "amount": 100, "method": "paystack"}, format="json")
        self.assertEqual(r.status_code, 400)  # Paystack payments only come from Paystack
        r = self.bursar.post("/api/fees/payments", {"payer": self.mum.pk, "amount": 0, "method": "cash"}, format="json")
        self.assertEqual(r.status_code, 400)
        stranger = Guardian.objects.create(school=self.other, full_name="Bola Ade")
        r = self.bursar.post("/api/fees/payments", {"payer": stranger.pk, "amount": 100, "method": "cash"}, format="json")
        self.assertEqual(r.status_code, 400)
        pay = self.bursar.post("/api/fees/payments", {"payer": self.mum.pk, "amount": 100, "method": "cash"}, format="json").json()
        self.assertEqual(self.bursar.delete(f"/api/fees/payments/{pay['id']}").status_code, 405)
        self.assertEqual(self.bursar.patch(f"/api/fees/payments/{pay['id']}", {"amount": 1}, format="json").status_code, 405)
        self.assertEqual(self.bursar.post("/api/fees/invoices", {}, format="json").status_code, 405)

    def test_discount_flow(self):
        item = self.set_prices()
        self.bursar.post("/api/fees/bill-term", {}, format="json")
        invoice = self.bursar.get("/api/fees/invoices").json()["results"][0]
        r = self.bursar.post(f"/api/fees/invoices/{invoice['id']}/discount",
                             {"percent": 10, "fee_item": item["id"], "reason": "Sibling discount"}, format="json")
        self.assertEqual(r.json()["total"], kobo(120_000))  # pending
        line = [l for l in r.json()["lines"] if l["kind"] == "discount"][0]
        # The bursar can't approve; the proprietor can.
        self.assertEqual(self.bursar.post(f"/api/fees/invoices/{invoice['id']}/approve-discount", {"line": line["id"]},
                                          format="json").status_code, 403)
        r = self.owner.post(f"/api/fees/invoices/{invoice['id']}/approve-discount", {"line": line["id"]}, format="json")
        self.assertEqual(r.json()["total"], kobo(108_000))

    def test_only_money_roles_see_fees(self):
        self.assertEqual(self.as_role("teacher").get("/api/fees/invoices").status_code, 403)
        self.assertEqual(self.as_role("principal").get("/api/fees/invoices").status_code, 200)
        r = self.as_role("principal").post("/api/fees/payments", {"payer": self.mum.pk, "amount": 100, "method": "cash"}, format="json")
        self.assertEqual(r.status_code, 403)  # can see fees, can't record payments

    def test_other_school_sees_none_of_it(self):
        self.set_prices()
        self.bursar.post("/api/fees/bill-term", {}, format="json")
        theirs = self.as_role("bursar", school=self.other)
        self.assertEqual(theirs.get("/api/fees/invoices").json()["count"], 0)
        self.assertEqual(theirs.get(f"/api/fees/families/{self.mum.pk}").status_code, 404)
        self.assertEqual(theirs.get("/api/fees/debtors").json()["debtors"], [])
