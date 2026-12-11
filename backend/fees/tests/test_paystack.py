import hashlib
import hmac
import json
from datetime import date, timedelta
from unittest import mock

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from academics.models import AcademicSession, ClassArm, Level, Term
from accounts.models import User
from fees import online, services
from fees.models import FeeItem, FeeRate, Invoice, Payment, PaystackCharge, PaystackEvent
from fees.money import kobo
from people.models import Enrolment, Guardian, Student, StudentGuardian
from plans.models import Plan, Subscription
from schools.models import Membership, School

SECRET = "sk_test_eduos_not_real"


def signed(body: dict) -> tuple[bytes, str]:
    raw = json.dumps(body).encode()
    return raw, hmac.new(SECRET.encode(), raw, hashlib.sha512).hexdigest()


def paystack_tx(reference, amount, status="success", **extra):
    return {"reference": reference, "amount": amount, "status": status, "currency": "NGN",
            "paid_at": "2026-12-11T10:15:00.000Z", "channel": "card", "fees": 2_500, **extra}


@override_settings(PAYSTACK_SECRET_KEY=SECRET, FRONTEND_URL="https://app.eduos.com")
class PaystackTests(TestCase):
    def setUp(self):
        cache.clear()
        s = self.school = School.objects.create(name="Academia Elite School", subdomain="academia",
                                                paystack_subaccount="ACCT_test123")
        session = AcademicSession.objects.create(school=s, name="2026/2027", starts_on=date(2026, 9, 1), ends_on=date(2027, 7, 31))
        self.term = Term.objects.create(school=s, session=session, number=1, is_current=True)
        level = Level.objects.create(school=s, name="JSS1", order=1)
        arm = ClassArm.objects.create(school=s, level=level, name="A")
        FeeRate.objects.create(school=s, term=self.term, fee_item=FeeItem.objects.create(school=s, name="Tuition"),
                               amount=kobo(150_000))
        self.mum = Guardian.objects.create(school=s, full_name="Ngozi Eze", phone="0809")
        kid = Student.objects.create(school=s, first_name="Obinna", surname="Eze")
        Enrolment.objects.create(school=s, student=kid, session=session, class_arm=arm)
        StudentGuardian.objects.create(school=s, student=kid, guardian=self.mum, relationship="mother", is_primary=True)
        services.bill_term(None, self.term)
        self.invoice = Invoice.objects.get()

        user = User.objects.create_user("bursar@x.ng", "Long-pass-word-1")
        Membership.objects.create(user=user, school=s, roles=["bursar"])
        user.two_step_secret, user.two_step_enabled_at = "JBSWY3DPEHPK3PXP", user.date_joined
        user.save()
        self.api = APIClient(HTTP_X_SCHOOL="academia")
        self.api.force_login(user)
        self.public = APIClient()

    def link(self, amount=None):
        data = {"authorization_url": "https://checkout.paystack.com/abc123", "access_code": "abc123", "reference": "x"}
        with mock.patch("fees.paystack.initialize", return_value=data) as init:
            r = self.api.post(f"/api/fees/invoices/{self.invoice.pk}/pay-online",
                              {} if amount is None else {"amount": amount}, format="json")
        return r, init

    def webhook(self, body, signature=None):
        raw, sig = signed(body)
        return self.public.post("/api/paystack/webhook", raw, content_type="application/json",
                                HTTP_X_PAYSTACK_SIGNATURE=signature if signature is not None else sig)

    def test_make_a_payment_link(self):
        r, init = self.link()
        self.assertEqual(r.status_code, 201, r.content)
        body = r.json()
        self.assertEqual((body["link"], body["amount"]), ("https://checkout.paystack.com/abc123", kobo(150_000)))
        self.assertRegex(body["reference"], r"^AES-PS-[0-9A-F]{12}$")
        self.assertIn("Obinna's First term", body["message"])
        sent = init.call_args.kwargs
        self.assertEqual((sent["subaccount"], sent["bearer"], sent["amount"]), ("ACCT_test123", "subaccount", kobo(150_000)))
        self.assertEqual(sent["email"], f"{self.mum.parent_id.lower()}@parents.eduos.com")  # no email on file
        self.assertEqual(sent["callback_url"], "https://app.eduos.com/pay/done")

    def test_link_rules(self):
        self.assertEqual(self.link(kobo(200_000))[0].status_code, 400)  # more than owed
        self.assertEqual(self.link(kobo(50))[0].status_code, 400)       # under ₦100
        School.objects.filter(pk=self.school.pk).update(paystack_subaccount="")
        r, _ = self.link()
        self.assertEqual(r.json()["code"], "online_payments_not_ready")

    def test_starter_package_has_no_online_payments(self):
        Subscription.objects.filter(school=self.school).update(plan=Plan.objects.get(code="starter"))
        r, _ = self.link()
        self.assertEqual((r.status_code, r.json()["code"]), (403, "upgrade_required"))

    def test_webhook_records_the_payment_once(self):
        reference = self.link(kobo(100_000))[0].json()["reference"]
        notice = {"event": "charge.success", "data": paystack_tx(reference, kobo(100_000))}
        with mock.patch("fees.paystack.verify", return_value=paystack_tx(reference, kobo(100_000))):
            r = self.webhook(notice)
            self.assertEqual((r.status_code, r.json()["outcome"]), (200, "Paid."))
            # Paystack resends the same notice, and the reconciliation finds it too.
            self.assertEqual(self.webhook(notice).json()["outcome"], "Already received.")
            with mock.patch("fees.paystack.successful_transactions", return_value=[paystack_tx(reference, kobo(100_000))]):
                services_result = online.reconcile()
        self.assertEqual(services_result["settled"], 0)
        self.assertEqual(Payment.objects.count(), 1)
        payment = Payment.objects.get()
        self.assertEqual((payment.method, payment.amount, payment.reference), ("paystack", kobo(100_000), reference))
        self.assertEqual(self.invoice.balance, kobo(50_000))
        charge = PaystackCharge.objects.get()
        self.assertEqual((charge.status, charge.channel, charge.paystack_fees), ("success", "card", 2_500))

    def test_forged_webhooks_are_refused(self):
        reference = self.link()[0].json()["reference"]
        notice = {"event": "charge.success", "data": paystack_tx(reference, kobo(150_000))}
        self.assertEqual(self.webhook(notice, signature="0" * 128).status_code, 401)
        self.assertEqual(self.webhook(notice, signature="").status_code, 401)
        with override_settings(PAYSTACK_SECRET_KEY=""):
            self.assertEqual(self.webhook(notice).status_code, 401)
        self.assertEqual(Payment.objects.count(), 0)
        self.assertEqual(PaystackEvent.objects.count(), 0)

    def test_webhook_for_someone_else(self):
        notice = {"event": "charge.success", "data": paystack_tx("NOT-OURS-1", 500)}
        with mock.patch("fees.paystack.verify", return_value=notice["data"]):
            self.assertEqual(self.webhook(notice).json()["outcome"], "Not one of ours.")
        self.assertEqual(self.webhook({"event": "transfer.success", "data": {"reference": "T1"}}).json()["outcome"],
                         "Ignored transfer.success.")
        self.assertEqual(Payment.objects.count(), 0)

    def test_return_page_records_it_if_the_webhook_is_late(self):
        reference = self.link()[0].json()["reference"]
        with mock.patch("fees.paystack.verify", return_value=paystack_tx(reference, kobo(150_000))):
            r = self.public.get(f"/api/paystack/payments/{reference}")
        body = r.json()
        self.assertEqual((body["status"], body["amount"]), ("success", kobo(150_000)))
        self.assertRegex(body["receipt_number"], r"^AES-RCT-\d{5}$")
        self.assertNotIn("family", body)
        self.assertEqual(self.invoice.balance, 0)
        self.assertEqual(self.public.get("/api/paystack/payments/NOPE").status_code, 404)

    def test_reconcile_catches_missed_webhooks_and_old_links(self):
        reference = self.link(kobo(60_000))[0].json()["reference"]
        old_ref = self.link(kobo(10_000))[0].json()["reference"]
        PaystackCharge.objects.filter(reference=old_ref).update(created_at=timezone.now() - timedelta(days=2))
        from fees import online

        with mock.patch("fees.paystack.successful_transactions",
                        return_value=[paystack_tx(reference, kobo(60_000)), paystack_tx("SOMEONE-ELSE", 100)]):
            result = online.reconcile()
        self.assertEqual((result["settled"], result["not_ours"], result["marked_not_completed"]), (1, ["SOMEONE-ELSE"], 1))
        self.assertEqual(self.invoice.balance, kobo(90_000))
        self.assertEqual(PaystackCharge.objects.get(reference=old_ref).status, "abandoned")

    def test_amount_differs_or_bill_already_paid(self):
        reference = self.link(kobo(150_000))[0].json()["reference"]
        # Meanwhile the parent also paid cash at the office.
        services.record_payment(None, self.mum, kobo(150_000), "cash")
        from fees import online

        online.settle(reference, paystack_tx(reference, kobo(140_000)))
        charge = PaystackCharge.objects.get()
        self.assertIn("Asked for ₦150,000, paid ₦140,000.", charge.problem)
        # The online money is still recorded, as credit for the family.
        self.assertEqual(services.family_credit(self.mum), kobo(140_000))

    def test_failed_and_foreign_currency(self):
        from fees import online

        ref1 = self.link(kobo(20_000))[0].json()["reference"]
        online.settle(ref1, paystack_tx(ref1, kobo(20_000), status="failed"))
        self.assertEqual(PaystackCharge.objects.get(reference=ref1).status, "failed")
        ref2 = self.link(kobo(20_000))[0].json()["reference"]
        online.settle(ref2, paystack_tx(ref2, 2_000, currency="USD"))
        self.assertIn("USD", PaystackCharge.objects.get(reference=ref2).problem)
        self.assertEqual(Payment.objects.count(), 0)

    def test_signature_check(self):
        from fees import paystack

        raw, sig = signed({"a": 1})
        self.assertTrue(paystack.signature_valid(raw, sig))
        self.assertTrue(paystack.signature_valid(raw, sig.upper()))
        self.assertFalse(paystack.signature_valid(raw + b" ", sig))
