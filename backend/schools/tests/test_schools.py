from django.core.exceptions import ValidationError
from django.test import TestCase

from accounts.models import User
from schools.ids import check_char, is_school_id, make_school_id
from schools.models import Membership, School


class SchoolIdTests(TestCase):
    def test_made_ids_are_valid_and_typos_are_caught(self):
        for _ in range(200):
            sid = make_school_id()
            self.assertTrue(is_school_id(sid), sid)
            body = sid[4:9]
            wrong = "3" if body[0] != "3" else "4"
            self.assertFalse(is_school_id(f"EDU-{wrong}{body[1:]}{sid[-1]}"))

    def test_matches_frontend_check_character(self):
        # Worked by hand from frontend/src/lib/school-id.ts
        body = "7K3Q9"
        total = sum("23456789ABCDEFGHJKMNPQRSTUVWXYZ".index(c) * (i + 2) for i, c in enumerate(body))
        self.assertEqual(check_char(body), "23456789ABCDEFGHJKMNPQRSTUVWXYZ"[total % 31])

    def test_school_gets_permanent_id(self):
        school = School.objects.create(name="Grace Academy")
        self.assertTrue(is_school_id(school.school_id))
        first = school.school_id
        school.name = "Grace Academy Aba"
        school.save()
        school.refresh_from_db()
        self.assertEqual(school.school_id, first)
        self.assertEqual(school.code, first[4:])

    def test_running_numbers(self):
        school = School.objects.create(name="Grace")
        self.assertEqual([school.next_number("staff") for _ in range(3)], [1, 2, 3])
        self.assertEqual(school.next_number("student"), 1)


class MembershipTests(TestCase):
    def setUp(self):
        self.school = School.objects.create(name="Grace")
        self.user = User.objects.create_user("Ada@Example.com", password="pw-12345-long")

    def test_email_is_lowercased(self):
        self.assertEqual(self.user.email, "ada@example.com")

    def test_roles_must_be_known(self):
        with self.assertRaises(ValidationError):
            Membership.objects.create(user=self.user, school=self.school, roles=["headmaster"])
        with self.assertRaises(ValidationError):
            Membership.objects.create(user=self.user, school=self.school, roles=[])

    def test_senior_roles_need_two_step(self):
        m = Membership.objects.create(user=self.user, school=self.school, roles=["teacher", "bursar", "teacher"])
        self.assertEqual(m.roles, ["bursar", "teacher"])
        self.assertTrue(m.needs_two_step)
        m.roles = ["teacher"]
        self.assertFalse(m.needs_two_step)
