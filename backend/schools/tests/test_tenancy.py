from django.contrib.auth import get_user_model
from django.test import TestCase

from schools.models import Membership, School


class TenancyTests(TestCase):
    def setUp(self):
        self.a = School.objects.create(name="Alpha", slug="alpha")
        self.b = School.objects.create(name="Beta", slug="beta")
        self.user = get_user_model().objects.create_user("bursar@alpha.test", password="pw-12345-long")
        Membership.objects.create(user=self.user, school=self.a, roles=["bursar"])

    def test_health(self):
        self.assertEqual(self.client.get("/api/health").json(), {"ok": True})

    def test_member_gets_their_school(self):
        from django.test import RequestFactory

        from schools.middleware import TenantMiddleware

        seen = {}

        def view(request):
            seen["school"], seen["roles"] = request.school, request.roles
            return None

        mw = TenantMiddleware(view)
        req = RequestFactory().get("/", HTTP_X_SCHOOL="alpha")
        req.user = self.user
        mw(req)
        self.assertEqual(seen, {"school": self.a, "roles": ["bursar"]})

        # Naming another school gives no school at all.
        req = RequestFactory().get("/", HTTP_X_SCHOOL="beta")
        req.user = self.user
        mw(req)
        self.assertIsNone(seen["school"])
