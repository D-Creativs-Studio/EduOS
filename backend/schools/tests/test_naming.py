from django.core.exceptions import ValidationError
from django.test import RequestFactory, TestCase, override_settings

from accounts.models import User
from schools.middleware import TenantMiddleware, subdomain_from_host
from schools.models import Membership, School
from schools.naming import id_code_problem, subdomain_problem, suggest_id_code, suggest_subdomain


class SuggestionTests(TestCase):
    def test_suggestions(self):
        self.assertEqual(suggest_id_code("Academia Elite School"), "AES")
        self.assertEqual(suggest_id_code("The Grace Academy of Aba"), "GAA")
        self.assertEqual(suggest_id_code("Kings"), "KIN")
        self.assertEqual(suggest_id_code("St. Mary's Nursery & Primary School, Enugu"), "SMSN")
        self.assertEqual(suggest_subdomain("Academia Elite School"), "academia-elite-school")
        self.assertEqual(suggest_subdomain("St. Mary's Nursery & Primary School, Enugu"), "st-marys-nursery-primary-schoo")

    def test_rules(self):
        self.assertIsNone(subdomain_problem("academia"))
        for bad in ("ab", "-academia", "academia-", "Academia", "aca demia", "aca--demia", "www", "api", "x" * 31):
            self.assertIsNotNone(subdomain_problem(bad), bad)
        self.assertIsNone(id_code_problem("AES"))
        for bad in ("A", "aes", "1AB", "ABCDEF", "A-B", "EDU", "STF"):
            self.assertIsNotNone(id_code_problem(bad), bad)


class SchoolNamingTests(TestCase):
    def test_filled_in_from_the_name(self):
        school = School.objects.create(name="Academia Elite School")
        self.assertEqual((school.subdomain, school.id_code), ("academia-elite-school", "AES"))
        self.assertEqual(school.web_address, "https://academia-elite-school.eduos.com")

    def test_clashes_get_a_number(self):
        School.objects.create(name="Academia Elite School")
        second = School.objects.create(name="Academia Elite School")
        self.assertEqual((second.subdomain, second.id_code), ("academia-elite-school-2", "AES2"))

    def test_chosen_names_are_checked(self):
        School.objects.create(name="Academia", subdomain="academia", id_code="AES")
        with self.assertRaises(ValidationError):
            School.objects.create(name="Other", subdomain="academia")
        with self.assertRaises(ValidationError):
            School.objects.create(name="Other", id_code="aes")  # same code, any case
        with self.assertRaises(ValidationError):
            School.objects.create(name="Other", subdomain="admin")
        s = School.objects.create(name="Other", subdomain="Other-School", id_code="os")
        self.assertEqual((s.subdomain, s.id_code), ("other-school", "OS"))


@override_settings(EDUOS_ROOT_DOMAIN="eduos.com", ALLOWED_HOSTS=[".eduos.com", "testserver"])
class TenantLookupTests(TestCase):
    def setUp(self):
        self.a = School.objects.create(name="Academia", subdomain="academia")
        self.b = School.objects.create(name="Bethel", subdomain="bethel")
        self.user = User.objects.create_user("bursar@academia.test", password="pw-12345-long")
        Membership.objects.create(user=self.user, school=self.a, roles=["bursar"])

    def run_mw(self, user=None, **extra):
        seen = {}

        def view(request):
            seen.update(tenant=request.tenant, school=request.school, roles=request.roles)

        req = RequestFactory().get("/", **extra)
        req.user = user or type("Anon", (), {"is_authenticated": False})()
        TenantMiddleware(view)(req)
        return seen

    def test_subdomain_from_host(self):
        self.assertEqual(subdomain_from_host("academia.eduos.com"), "academia")
        self.assertEqual(subdomain_from_host("Academia.EduOS.com:443"), "academia")
        self.assertIsNone(subdomain_from_host("eduos.com"))
        self.assertIsNone(subdomain_from_host("a.b.eduos.com"))
        self.assertIsNone(subdomain_from_host("academia.eduos.com.evil.ng"))

    def test_address_names_the_school(self):
        seen = self.run_mw(HTTP_HOST="academia.eduos.com")
        self.assertEqual((seen["tenant"], seen["school"]), (self.a, None))  # not signed in
        seen = self.run_mw(self.user, HTTP_HOST="academia.eduos.com")
        self.assertEqual((seen["school"], seen["roles"]), (self.a, ["bursar"]))

    def test_member_of_one_school_sees_nothing_of_another(self):
        seen = self.run_mw(self.user, HTTP_HOST="bethel.eduos.com")
        self.assertEqual((seen["tenant"], seen["school"], seen["roles"]), (self.b, None, []))

    def test_header_for_the_app(self):
        seen = self.run_mw(self.user, HTTP_X_SCHOOL="academia")
        self.assertEqual(seen["school"], self.a)

    def test_unknown_school(self):
        self.assertIsNone(self.run_mw(self.user, HTTP_HOST="nobody.eduos.com")["tenant"])
