from django.test import SimpleTestCase

from accounts import totp


class TotpTests(SimpleTestCase):
    # RFC 6238 test vectors (SHA-1, 8 digits, secret "12345678901234567890").
    SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"

    def test_rfc_vectors(self):
        for t, expected in ((59, "94287082"), (1111111109, "07081804"), (1234567890, "89005924"), (2000000000, "69279037")):
            self.assertEqual(totp.code_at(self.SECRET, t // 30, digits=8), expected)

    def test_verify_drift_and_reuse(self):
        now = 1_800_000_000
        step = now // 30
        code = totp.code_at(self.SECRET, step)
        self.assertEqual(totp.verify(self.SECRET, code, now=now), step)
        self.assertEqual(totp.verify(self.SECRET, code, now=now + 30), step)  # phone 30 s behind
        self.assertIsNone(totp.verify(self.SECRET, code, now=now + 90))      # too old
        self.assertIsNone(totp.verify(self.SECRET, code, last_step=step, now=now))  # already used
        self.assertEqual(totp.verify(self.SECRET, f"{code[:3]} {code[3:]}", now=now), step)  # spaces are fine
        self.assertIsNone(totp.verify(self.SECRET, "12345", now=now))

    def test_new_secret_and_uri(self):
        secret = totp.new_secret()
        self.assertEqual(len(secret), 32)
        uri = totp.setup_uri(secret, "ada@grace.ng")
        self.assertTrue(uri.startswith("otpauth://totp/EduOS%3Aada%40grace.ng?secret="))
        self.assertIn("issuer=EduOS", uri)
