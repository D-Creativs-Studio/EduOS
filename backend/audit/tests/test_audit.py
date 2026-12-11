from django.test import TestCase

from audit.models import AuditEvent
from schools.models import School


class AuditTests(TestCase):
    def test_entries_cannot_change(self):
        school = School.objects.create(name="Academia", subdomain="academia")
        event = AuditEvent.objects.create(school=school, area="Money", action="x", summary="Recorded a payment")
        self.assertEqual(event.display_id, f"ACA-LOG-{event.pk:05d}")
        event.summary = "Something else"
        with self.assertRaises(PermissionError):
            event.save()
        with self.assertRaises(PermissionError):
            event.delete()
        with self.assertRaises(PermissionError):
            AuditEvent.objects.filter(pk=event.pk).update(summary="x")
        with self.assertRaises(PermissionError):
            AuditEvent.objects.all().delete()
        self.assertEqual(AuditEvent.objects.get().summary, "Recorded a payment")
