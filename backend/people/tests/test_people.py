from datetime import date

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone

from academics.models import AcademicSession, ClassArm, Level, Term
from people.models import Enrolment, Guardian, Staff, Student, StudentGuardian
from schools.models import School


def make_school(name: str) -> School:
    return School.objects.create(name=name)


class PeopleTests(TestCase):
    def setUp(self):
        self.a = make_school("Alpha")
        self.b = make_school("Beta")
        self.session = AcademicSession.objects.create(
            school=self.a, name="2026/2027", starts_on=date(2026, 9, 1), ends_on=date(2027, 7, 31)
        )
        self.jss1 = Level.objects.create(school=self.a, name="JSS1", order=1)
        self.jss1a = ClassArm.objects.create(school=self.a, level=self.jss1, name="A")

    def test_ids_start_with_the_school_code(self):
        self.assertEqual((self.a.id_code, self.b.id_code), ("ALP", "BET"))
        s1 = Staff.objects.create(school=self.a, first_name="Ngozi", surname="Eze")
        s2 = Staff.objects.create(school=self.a, first_name="Ike", surname="Ibe")
        self.assertEqual((s1.staff_id, s2.staff_id), ("ALP-STF-001", "ALP-STF-002"))
        self.assertEqual(Staff.objects.create(school=self.b, first_name="B", surname="A").staff_id, "BET-STF-001")
        st = Student.objects.create(school=self.a, first_name="Amaka", surname="Okeke")
        self.assertEqual(st.admission_number, "ALP-STU-0001")
        mum = Guardian.objects.create(school=self.a, full_name="Chioma Okeke")
        self.assertEqual(mum.parent_id, "ALP-PAR-0001")
        # Saving again keeps the same IDs.
        s1.save(); st.save(); mum.save()
        self.assertEqual((s1.staff_id, st.admission_number, mum.parent_id), ("ALP-STF-001", "ALP-STU-0001", "ALP-PAR-0001"))

    def test_code_is_fixed_once_ids_are_given_out(self):
        self.b.id_code = "BTA"
        self.b.save()  # nothing given out yet: fine
        Staff.objects.create(school=self.a, first_name="Ngozi", surname="Eze")
        self.a.refresh_from_db()
        self.a.id_code = "ALF"
        with self.assertRaises(ValidationError):
            self.a.save()

    def test_schools_own_admission_numbers(self):
        Student.objects.create(school=self.a, first_name="Ebuka", surname="Obi", admission_number="GA/2026/7")
        with self.assertRaises(IntegrityError), transaction.atomic():
            Student.objects.create(school=self.a, first_name="Ada", surname="Obi", admission_number="GA/2026/7")
        # The same number is fine in another school.
        Student.objects.create(school=self.b, first_name="Ada", surname="Obi", admission_number="GA/2026/7")

    def test_cannot_link_across_schools(self):
        st = Student.objects.create(school=self.b, first_name="Bisi", surname="Ola")
        with self.assertRaises(ValidationError):
            Enrolment.objects.create(school=self.b, student=st, session=self.session, class_arm=self.jss1a)
        teacher_b = Staff.objects.create(school=self.b, first_name="Tunde", surname="Ade")
        self.jss1a.form_teacher = teacher_b
        with self.assertRaises(ValidationError):
            self.jss1a.save()

    def test_one_class_per_session(self):
        st = Student.objects.create(school=self.a, first_name="Amaka", surname="Okeke")
        Enrolment.objects.create(school=self.a, student=st, session=self.session, class_arm=self.jss1a)
        jss1b = ClassArm.objects.create(school=self.a, level=self.jss1, name="B")
        with self.assertRaises(IntegrityError), transaction.atomic():
            Enrolment.objects.create(school=self.a, student=st, session=self.session, class_arm=jss1b)

    def test_guardians_and_consent(self):
        st = Student.objects.create(school=self.a, first_name="Amaka", surname="Okeke")
        mum = Guardian.objects.create(school=self.a, full_name="Chioma Okeke", phone="08035550142")
        dad = Guardian.objects.create(school=self.a, full_name="Emeka Okeke")
        link = StudentGuardian.objects.create(school=self.a, student=st, guardian=mum, relationship="mother", is_primary=True)
        self.assertFalse(link.has_consent)
        link.consent_given_at, link.consent_method = timezone.now(), "in_app"
        self.assertTrue(link.has_consent)
        link.consent_withdrawn_at = timezone.now()
        self.assertFalse(link.has_consent)
        with self.assertRaises(IntegrityError), transaction.atomic():
            StudentGuardian.objects.create(school=self.a, student=st, guardian=dad, relationship="father", is_primary=True)

    def test_for_school_never_leaks(self):
        Student.objects.create(school=self.a, first_name="Amaka", surname="Okeke")
        Student.objects.create(school=self.b, first_name="Bisi", surname="Ola")
        self.assertEqual(Student.objects.for_school(self.a).count(), 1)
        self.assertEqual(Student.objects.for_school(None).count(), 0)


class TermTests(TestCase):
    def setUp(self):
        self.a = make_school("Alpha")
        self.session = AcademicSession.objects.create(
            school=self.a, name="2026/2027", starts_on=date(2026, 9, 1), ends_on=date(2027, 7, 31)
        )

    def test_term_inside_session(self):
        with self.assertRaises(ValidationError):
            Term.objects.create(school=self.a, session=self.session, number=1,
                                starts_on=date(2026, 8, 1), ends_on=date(2026, 12, 8))
        with self.assertRaises(ValidationError):
            Term.objects.create(school=self.a, session=self.session, number=1,
                                starts_on=date(2026, 12, 8), ends_on=date(2026, 10, 8))

    def test_one_current_term(self):
        Term.objects.create(school=self.a, session=self.session, number=1, is_current=True)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Term.objects.create(school=self.a, session=self.session, number=2, is_current=True)

    def test_session_must_end_after_start(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            AcademicSession.objects.create(school=self.a, name="2027/2028",
                                           starts_on=date(2027, 9, 1), ends_on=date(2027, 8, 1))
