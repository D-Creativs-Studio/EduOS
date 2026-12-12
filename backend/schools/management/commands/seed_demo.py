"""
A sample school to click through: Academia Elite School, with classes,
staff, students and their parents, this term's prices, bills and some
payments. Run again and it does nothing; --reset rebuilds it.

No sign-in accounts are made. Create yours with createsuperuser, then give
yourself a role in the school in the admin panel (Memberships).
"""

import random
from datetime import date

from django.core.management.base import BaseCommand
from django.db import transaction

from academics.models import AcademicSession, ClassArm, ClassSubject, Level, Subject, Term
from fees import services as fees
from fees.models import FeeItem, FeeRate
from fees.money import kobo
from people.models import Enrolment, Guardian, Staff, Student, StudentGuardian
from schools.models import School

FIRST = ["Amaka", "Chinedu", "Ngozi", "Ikenna", "Chioma", "Uchenna", "Adanna", "Ebuka", "Ifunanya", "Nnamdi",
         "Oluchi", "Chibuike", "Ugochi", "Kamsi", "Ebere", "Ndubuisi", "Chiamaka", "Onyeka", "Zikora", "Tochukwu"]
LAST = ["Okeke", "Nwankwo", "Eze", "Okonkwo", "Obi", "Nwachukwu", "Ibe", "Anyanwu", "Uzor", "Chukwu",
        "Nnaji", "Ogbonna", "Okafor", "Agu", "Udeh", "Mbah", "Onwuka", "Ekwueme"]
ARMS = [("JSS1", 1, ["A", "B"]), ("JSS2", 2, ["A"]), ("JSS3", 3, ["B"]),
        ("SS1", 4, ["Science", "Arts"]), ("SS2", 5, ["Science"]), ("SS3", 6, ["Science"])]
SUBJECTS = ["English", "Mathematics", "Basic Science", "Civic Education", "Physics", "Chemistry", "Biology",
            "Literature", "Government", "Economics"]
SCIENCES = {"Mathematics", "Basic Science", "Physics", "Chemistry", "Biology"}
STAFF = [("Mrs.", "Ngozi", "Eze", "proprietor"), ("Dr.", "Chukwudi", "Ibe", "principal"),
         ("Mrs.", "Adaeze", "Nwankwo", "bursar"), ("Mr.", "Emeka", "Okafor", "hod"),
         ("Miss", "Chioma", "Eze", "teacher"), ("Mr.", "Obinna", "Nnadi", "teacher"),
         ("Mrs.", "Ifeoma", "Ogbu", "teacher"), ("Mr.", "Tunde", "Bello", "admin_officer")]


class Command(BaseCommand):
    help = "Create a sample school (Academia Elite School) to try EduOS with."

    def add_arguments(self, parser):
        parser.add_argument("--reset", action="store_true", help="Delete the sample school and make it again.")
        parser.add_argument("--students", type=int, default=60)

    @transaction.atomic
    def handle(self, *args, reset, students, **options):
        existing = School.objects.filter(subdomain="academia").first()
        if existing and not reset:
            self.stdout.write("The sample school is already there (use --reset to rebuild it).")
            return
        if existing:
            self.stdout.write("Removing the old sample school...")
            self._delete(existing)

        rng = random.Random(2026)
        s = School.objects.create(name="Academia Elite School", subdomain="academia", id_code="AES",
                                  motto="Knowledge and character", city="Enugu", state="Enugu",
                                  phone="0803 555 0100", email="info@academia.example",
                                  kind=School.Kind.SECONDARY)
        session = AcademicSession.objects.create(school=s, name="2026/2027", starts_on=date(2026, 9, 1), ends_on=date(2027, 7, 31))
        term = Term.objects.create(school=s, session=session, number=1, starts_on=date(2026, 10, 8), ends_on=date(2026, 12, 18),
                                   fees_due_on=date(2026, 10, 15), is_current=True)
        Term.objects.create(school=s, session=session, number=2, starts_on=date(2027, 1, 11), ends_on=date(2027, 4, 2),
                            fees_due_on=date(2027, 1, 20))
        Term.objects.create(school=s, session=session, number=3)

        staff = {}
        for title, first, last, job in STAFF:
            staff.setdefault(job, []).append(Staff.objects.create(
                school=s, title=title, first_name=first, surname=last, job_role=job, status=Staff.Status.ACTIVE,
                department="Sciences" if job == "hod" else "",
                email=f"{first.lower()}.{last.lower()}@academia.example", phone=f"0803 555 {rng.randint(1000, 9999)}"))
        teachers = staff["teacher"] + staff["hod"]

        arms, levels = [], {}
        for name, order, arm_names in ARMS:
            level = levels[name] = Level.objects.create(school=s, name=name, order=order)
            for arm_name in arm_names:
                arms.append(ClassArm.objects.create(school=s, level=level, name=arm_name, form_teacher=rng.choice(teachers)))
        subjects = [Subject.objects.create(school=s, name=n, department="Sciences" if n in SCIENCES else "")
                    for n in SUBJECTS]
        for arm in arms:
            for subject in subjects[:6]:
                ClassSubject.objects.create(school=s, class_arm=arm, subject=subject, teacher=rng.choice(teachers))

        # The Fees page's price list.
        tuition = FeeItem.objects.create(school=s, name="Tuition")
        for name in ("JSS1", "JSS2", "JSS3"):
            FeeRate.objects.create(school=s, term=term, fee_item=tuition, level=levels[name], amount=kobo(120_000))
        for name in ("SS1", "SS2", "SS3"):
            FeeRate.objects.create(school=s, term=term, fee_item=tuition, level=levels[name], amount=kobo(145_000))
        FeeRate.objects.create(school=s, term=term, fee_item=FeeItem.objects.create(school=s, name="Development levy"), amount=kobo(15_000))
        lab = FeeItem.objects.create(school=s, name="Lab fee")
        for arm in arms:
            if arm.name == "Science":
                FeeRate.objects.create(school=s, term=term, fee_item=lab, class_arm=arm, amount=kobo(10_000))
        FeeRate.objects.create(school=s, term=term, fee_item=FeeItem.objects.create(school=s, name="Exam and report card"),
                               amount=kobo(15_000))
        FeeItem.objects.create(school=s, name="School bus", is_optional=True)

        # Families of one to three children.
        made, families = 0, []
        while made < students:
            surname = rng.choice(LAST)
            parent = Guardian.objects.create(
                school=s, title=rng.choice(["Mr.", "Mrs."]), full_name=f"{rng.choice(FIRST)} {surname}",
                phone="" if rng.random() < 0.05 else f"080{rng.randint(1, 9)} 555 {rng.randint(1000, 9999)}")
            families.append(parent)
            for _ in range(min(rng.choice([1, 1, 2, 2, 3]), students - made)):
                child = Student.objects.create(school=s, first_name=rng.choice(FIRST), surname=surname,
                                               gender=rng.choice(["female", "male"]), admitted_on=date(2024, 9, 9))
                Enrolment.objects.create(school=s, student=child, session=session, class_arm=rng.choice(arms))
                StudentGuardian.objects.create(school=s, student=child, guardian=parent,
                                               relationship=rng.choice(["mother", "father"]), is_primary=True)
                made += 1

        billed = fees.bill_term(None, term)
        # Most families have paid something.
        methods = ["transfer", "transfer", "pos", "cash"]
        for parent in families:
            owed = fees.family_owing(parent)
            roll = rng.random()
            if roll < 0.55:
                fees.record_payment(None, parent, owed, rng.choice(methods))
            elif roll < 0.8:
                fees.record_payment(None, parent, round(owed * rng.uniform(0.3, 0.8), -5), rng.choice(methods))

        registers, sheets = self._attendance_and_scores(s, term, arms, rng)

        rows = fees.debtors(s, term)
        self.stdout.write(self.style.SUCCESS(
            f"Made {s.name} ({s.id_code}, {s.subdomain}): {len(arms)} classes, {len(STAFF)} staff, {made} students in "
            f"{len(families)} families, {billed['billed']} bills, {len(rows)} families still owing, "
            f"{registers} registers, {sheets} subjects scored."))
        self.stdout.write("Next: create your account (createsuperuser), then in the admin panel add a Membership "
                          "for you in Academia Elite School with the roles you want to try.")

    def _attendance_and_scores(self, s, term, arms, rng):
        """Two weeks of registers, scores in every subject, some comments."""
        from datetime import timedelta
        from types import SimpleNamespace

        from django.contrib.auth.models import AnonymousUser
        from django.utils import timezone

        from approvals import services as approvals
        from attendance import services as attendance
        from schools.models import SchoolConfig
        from schools.roles import create as make_role
        from results.models import ReportExtra, Score, ScoreComponent, ScoreSheet

        system = SimpleNamespace(user=AnonymousUser(), META={}, school=s, tenant=s, roles=[])
        chain = SchoolConfig.for_school(s).results_chain
        # A role this school made for itself, to show the role builder.
        make_role(s, "Exams officer", ["school.view", "students.view", "results.view", "results.view_all",
                                       "results.publish", "attendance.view"])
        today = timezone.localdate()
        days, day = [], min(today, term.ends_on)
        while len(days) < 10 and day >= term.starts_on:
            if day.weekday() < 5:
                days.append(day)
            day -= timedelta(days=1)
        registers = 0
        for arm in arms:
            kids = list(attendance.roster(arm, term))
            for on in reversed(days):
                marks = {k.pk: "absent" for k in rng.sample(kids, min(len(kids), rng.choice([0, 0, 1, 1, 2])))}
                for k in rng.sample(kids, min(len(kids), rng.choice([0, 1]))):
                    marks.setdefault(k.pk, "late")
                attendance.submit(system, arm, on, marks)
                registers += 1

        components = list(ScoreComponent.objects.filter(school=s))
        sheets = 0
        for arm in arms:
            kids = list(attendance.roster(arm, term))
            ability = {k.pk: rng.uniform(0.35, 0.95) for k in kids}
            for cs in arm.subjects.all():
                sheet = ScoreSheet.objects.create(school=s, term=term, class_subject=cs,
                                                  status=rng.choice(["draft", "submitted", "submitted", "approved"]))
                Score.objects.bulk_create(
                    Score(school=s, sheet=sheet, student=k, component=c,
                          value=max(0, min(c.max_score, round(c.max_score * rng.gauss(ability[k.pk], 0.1)))))
                    for k in kids for c in components)
                if sheet.status == "submitted":  # waiting for the HOD
                    approvals.start(system, chain, sheet, f"{cs.subject.name} scores, {arm}, {term}")
                sheets += 1
            for k in kids[:3]:
                ReportExtra.objects.create(school=s, term=term, student=k,
                                           teacher_comment=f"{k.first_name} is attentive and helpful in class.",
                                           ratings={"Punctuality": rng.randint(3, 5), "Neatness": rng.randint(3, 5),
                                                    "Handwriting": rng.randint(2, 5)})
        return registers, sheets

    def _delete(self, school):
        from audit.models import AuditEvent
        from fees.models import Allocation, Invoice, InvoiceLine, Payment, PaystackCharge

        # Money records are protected from deletion in normal use; the
        # sample school is the one place they are cleared.
        PaystackCharge.objects.filter(school=school)._raw_delete(PaystackCharge.objects.db)
        Allocation.objects.filter(school=school)._raw_delete(Allocation.objects.db)
        Payment.objects.filter(school=school)._raw_delete(Payment.objects.db)
        InvoiceLine.objects.filter(school=school).delete()
        Invoice.objects.filter(school=school).delete()
        AuditEvent.objects.filter(school=school)._raw_delete(AuditEvent.objects.db)
        from approvals.models import Approval, ApprovalChain
        from attendance.models import Register
        from results.models import ReportExtra, ScoreSheet

        from schools.models import SchoolConfig, SchoolRole

        Approval.objects.filter(school=school).delete()
        SchoolConfig.objects.filter(school=school).update(results_chain=None)
        ApprovalChain.objects.filter(school=school).delete()
        SchoolRole.objects.filter(school=school).delete()
        Register.objects.filter(school=school).delete()
        ScoreSheet.objects.filter(school=school).delete()
        ReportExtra.objects.filter(school=school).delete()
        Enrolment.objects.filter(school=school).delete()
        ClassSubject.objects.filter(school=school).delete()
        FeeRate.objects.filter(school=school).delete()
        FeeItem.objects.filter(school=school).delete()
        ClassArm.objects.filter(school=school).delete()
        school.delete()
