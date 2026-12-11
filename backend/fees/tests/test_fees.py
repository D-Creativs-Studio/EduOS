from datetime import date

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import RequestFactory, TestCase

from academics.models import AcademicSession, ClassArm, Level, Term
from accounts.models import User
from fees import services as fees
from fees.models import Allocation, FeeItem, FeeRate, Invoice, InvoiceLine, Payment
from fees.money import kobo, naira
from people.models import Enrolment, Guardian, Student, StudentGuardian
from schools.models import School

N = kobo  # naira -> kobo, to keep the numbers readable


def as_user(user):
    request = RequestFactory().post("/")
    request.user = user
    request.roles = ["bursar"]
    return request


class MoneyTests(TestCase):
    def test_kobo_and_naira(self):
        self.assertEqual(kobo(85_000), 8_500_000)
        self.assertEqual(kobo("1500.50"), 150_050)
        with self.assertRaises(ValueError):
            kobo("10.005")
        self.assertEqual(naira(8_500_000), "₦85,000")
        self.assertEqual(naira(150_050), "₦1,500.50")
        self.assertEqual(naira(-500), "-₦5")


class FeesBase(TestCase):
    def setUp(self):
        s = self.school = School.objects.create(name="Academia Elite School", subdomain="academia")
        self.session = AcademicSession.objects.create(school=s, name="2026/2027", starts_on=date(2026, 9, 1), ends_on=date(2027, 7, 31))
        self.term = Term.objects.create(school=s, session=self.session, number=1, starts_on=date(2026, 10, 8),
                                        ends_on=date(2026, 12, 8), fees_due_on=date(2026, 10, 15), is_current=True)
        jss1 = Level.objects.create(school=s, name="JSS1", order=1)
        ss1 = Level.objects.create(school=s, name="SS1", order=4)
        self.jss1a = ClassArm.objects.create(school=s, level=jss1, name="A")
        self.ss1sci = ClassArm.objects.create(school=s, level=ss1, name="Science")

        # The Fees page's price list.
        tuition = self.tuition = FeeItem.objects.create(school=s, name="Tuition")
        levy = FeeItem.objects.create(school=s, name="Development levy")
        lab = FeeItem.objects.create(school=s, name="Lab fee")
        exam = FeeItem.objects.create(school=s, name="Exam and report card")
        FeeItem.objects.create(school=s, name="School bus", is_optional=True)
        FeeRate.objects.create(school=s, term=self.term, fee_item=tuition, level=jss1, amount=N(120_000))
        FeeRate.objects.create(school=s, term=self.term, fee_item=tuition, level=ss1, amount=N(145_000))
        FeeRate.objects.create(school=s, term=self.term, fee_item=levy, amount=N(15_000))
        FeeRate.objects.create(school=s, term=self.term, fee_item=lab, class_arm=self.ss1sci, amount=N(10_000))
        FeeRate.objects.create(school=s, term=self.term, fee_item=exam, amount=N(15_000))

        # The Eze family: Chidera in SS1 Science, Obinna in JSS1 A.
        self.eze = Guardian.objects.create(school=s, full_name="Ngozi Eze", phone="08095550133")
        self.chidera = self.child("Chidera", "Eze", self.ss1sci, self.eze)
        self.obinna = self.child("Obinna", "Eze", self.jss1a, self.eze)

        self.bursar = User.objects.create_user("bursar@academia.ng", "x-long-password-1")
        self.owner = User.objects.create_user("owner@academia.ng", "x-long-password-2")
        self.req = as_user(self.bursar)

    def child(self, first, last, arm, guardian=None):
        st = Student.objects.create(school=self.school, first_name=first, surname=last)
        Enrolment.objects.create(school=self.school, student=st, session=self.session, class_arm=arm)
        if guardian is not None:
            StudentGuardian.objects.create(school=self.school, student=st, guardian=guardian, relationship="mother",
                                           is_primary=True)
        return st

    def bill(self, student):
        return Invoice.objects.get(student=student, term=self.term)

    def pay(self, amount, **kw):
        return fees.record_payment(self.req, self.eze, N(amount), "transfer", **kw)[0]


class BillingTests(FeesBase):
    def test_bills_use_the_most_specific_price(self):
        result = fees.bill_term(self.req, self.term)
        self.assertEqual((result["billed"], result["total"]), (2, N(335_000)))
        self.assertEqual(self.bill(self.chidera).total, N(185_000))  # 145 + 15 + 10 lab + 15
        self.assertEqual(self.bill(self.obinna).total, N(150_000))   # 120 + 15 + 15, no lab fee, no bus
        self.assertEqual(self.bill(self.obinna).payer, self.eze)
        self.assertEqual(self.bill(self.obinna).due_on, date(2026, 10, 15))
        self.assertRegex(self.bill(self.obinna).number, r"^AES-INV-0000[12]$")

    def test_billing_again_skips(self):
        fees.bill_term(self.req, self.term)
        again = fees.bill_term(self.req, self.term)
        self.assertEqual((again["billed"], again["skipped"]), (0, 2))
        self.assertEqual(Invoice.objects.count(), 2)

    def test_price_rules(self):
        with self.assertRaises(ValidationError):  # Development levy already has a whole-school price
            FeeRate.objects.create(school=self.school, term=self.term, fee_item=FeeItem.objects.get(name="Development levy"),
                                   amount=N(1))
        with self.assertRaises(IntegrityError), transaction.atomic():  # one scope only
            FeeRate.objects.create(school=self.school, term=self.term, fee_item=FeeItem.objects.get(name="School bus"),
                                   level=self.jss1a.level, class_arm=self.jss1a, amount=N(1))


class PaymentTests(FeesBase):
    def setUp(self):
        super().setUp()
        fees.bill_term(self.req, self.term)

    def test_part_payment_and_debtors_row(self):
        payment = self.pay(255_000)
        self.assertRegex(payment.receipt_number, r"^AES-RCT-00001$")
        # Oldest bill first: Chidera's (made first) is paid off, the rest goes to Obinna's.
        self.assertEqual(self.bill(self.chidera).balance, 0)
        self.assertEqual(self.bill(self.obinna).balance, N(80_000))
        self.assertEqual(payment.owing_after, N(80_000))

        [row] = fees.debtors(self.school, self.term, today=date(2026, 11, 24))
        self.assertEqual(row, {
            "id": self.eze.parent_id, "family": "Eze family", "phone": "08095550133",
            "children": "Chidera · SS1 Science, Obinna · JSS1 A",
            "billed": N(335_000), "owing": N(80_000), "days_late": 40, "status": "part",
        })

    def test_paid_in_full_leaves_the_list(self):
        self.pay(335_000)
        self.assertEqual(fees.debtors(self.school, self.term), [])

    def test_overpayment_becomes_credit_for_next_term(self):
        self.pay(400_000)
        self.assertEqual(fees.family_credit(self.eze), N(65_000))
        term2 = Term.objects.create(school=self.school, session=self.session, number=2, fees_due_on=date(2027, 1, 20))
        FeeRate.objects.create(school=self.school, term=term2, fee_item=self.tuition, amount=N(100_000))
        fees.bill_term(self.req, term2)
        self.assertEqual(fees.family_credit(self.eze), 0)
        self.assertEqual(fees.family_owing(self.eze), N(200_000) - N(65_000))

    def test_same_reference_never_pays_twice(self):
        first = self.pay(100_000, reference="TRF-20261124-0091")
        again, created = fees.record_payment(self.req, self.eze, N(100_000), "transfer", reference="TRF-20261124-0091")
        self.assertEqual((again.pk, created), (first.pk, False))
        self.assertEqual(Payment.objects.count(), 1)
        with self.assertRaises(fees.DuplicateReference):
            self.pay(50_000, reference="TRF-20261124-0091")

    def test_reverse_payment(self):
        payment = self.pay(100_000)
        with self.assertRaises(ValidationError):
            fees.reverse_payment(self.req, payment, "  ")
        fees.reverse_payment(self.req, payment, "Transfer bounced")
        self.assertEqual(fees.family_owing(self.eze), N(335_000))
        self.assertEqual(fees.debtors(self.school, self.term)[0]["status"], "none")
        payment.refresh_from_db()
        self.assertEqual((payment.status, payment.reversed_by), ("reversed", self.bursar))
        with self.assertRaises(PermissionError):
            payment.delete()

    def test_pay_one_childs_bill(self):
        self.pay(50_000, invoices=[self.bill(self.obinna)])
        self.assertEqual(self.bill(self.obinna).balance, N(100_000))
        self.assertEqual(self.bill(self.chidera).balance, N(185_000))

    def test_bad_amounts(self):
        for bad in (0, -5):
            with self.assertRaises(ValidationError):
                fees.record_payment(self.req, self.eze, bad, "cash")
        with self.assertRaises(ValidationError):
            fees.record_payment(self.req, self.eze, N(1), "bitcoin")

    def test_student_without_payer_still_shows(self):
        lone = self.child("Ada", "Obi", self.jss1a)
        fees.bill_term(self.req, self.term)
        rows = fees.debtors(self.school, self.term)
        self.assertIn("Ada Obi (no payer set)", [r["family"] for r in rows])
        self.assertEqual(self.bill(lone).payer, None)


class DiscountAndCancelTests(FeesBase):
    def setUp(self):
        super().setUp()
        fees.bill_term(self.req, self.term)

    def test_sibling_discount_needs_a_second_person(self):
        bill = self.bill(self.obinna)
        line = fees.request_discount(self.req, bill, percent=10, of_item=self.tuition, reason="Sibling discount")
        self.assertEqual(line.amount, N(12_000))
        self.assertEqual(bill.total, N(150_000))  # not yet approved
        with self.assertRaises(ValidationError):
            fees.approve_discount(self.req, line)  # the bursar who asked can't approve
        fees.approve_discount(as_user(self.owner), line)
        self.assertEqual(bill.total, N(138_000))
        self.assertEqual(line.description, "10% off Tuition")

    def test_discount_after_payment_gives_credit(self):
        self.pay(335_000)
        line = fees.request_discount(self.req, self.bill(self.obinna), amount=N(20_000), reason="Waiver")
        fees.approve_discount(as_user(self.owner), line)
        self.assertEqual(self.bill(self.obinna).balance, 0)
        self.assertEqual(fees.family_credit(self.eze), N(20_000))

    def test_discount_rules(self):
        bill = self.bill(self.obinna)
        for kwargs in ({"reason": "x"}, {"reason": "x", "amount": 1, "percent": 5}, {"reason": "", "amount": 1},
                       {"reason": "x", "percent": 150}, {"reason": "x", "amount": N(200_000)}):
            with self.assertRaises(ValidationError, msg=kwargs):
                fees.request_discount(self.req, bill, **kwargs)

    def test_cancel_moves_money_to_the_sibling(self):
        self.pay(150_000, invoices=[self.bill(self.obinna)])
        fees.cancel_invoice(self.req, self.bill(self.obinna), "Obinna left before term started")
        self.assertEqual(self.bill(self.obinna).balance, 0)
        self.assertEqual(self.bill(self.chidera).balance, N(35_000))  # 185k - the 150k moved over
        self.assertEqual(fees.family_credit(self.eze), 0)


class SeparationTests(FeesBase):
    def test_money_cannot_cross_schools(self):
        fees.bill_term(self.req, self.term)
        other = School.objects.create(name="Bethel College", subdomain="bethel")
        stranger = Guardian.objects.create(school=other, full_name="Bola Ade")
        payment = Payment.objects.create(school=other, payer=stranger, amount=N(1_000), method="cash")
        with self.assertRaises(ValidationError):
            Allocation.objects.create(school=other, payment=payment, invoice=self.bill(self.obinna), amount=N(1_000))
        self.assertEqual(InvoiceLine.objects.filter(school=other).count(), 0)
