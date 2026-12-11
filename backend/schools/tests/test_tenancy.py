from django.test import TestCase


class HealthTests(TestCase):
    def test_health(self):
        self.assertEqual(self.client.get("/api/health").json(), {"ok": True})
