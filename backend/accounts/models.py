"""
Everyone who signs in to EduOS: staff, parents and students. People sign in
with their email address. What they can do in a school comes from their
schools.Membership, not from this table.
"""

import hashlib
import secrets

from django.contrib.auth.models import AbstractUser, BaseUserManager
from django.db import models, transaction
from django.utils import timezone


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create(self, email, password, **extra):
        if not email:
            raise ValueError("An email address is required.")
        user = self.model(email=self.normalize_email(email).lower(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra):
        extra.setdefault("is_staff", False)
        extra.setdefault("is_superuser", False)
        return self._create(email, password, **extra)

    def create_superuser(self, email, password=None, **extra):
        extra.update(is_staff=True, is_superuser=True)
        return self._create(email, password, **extra)


class User(AbstractUser):
    username = None
    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=20, blank=True)
    # Set when the person must change a one-time password on first sign-in.
    must_change_password = models.BooleanField(default=False)

    # Two-step verification (PRD NFR-02). The secret is what the person's
    # authenticator app holds; last_step stops a code being used twice.
    two_step_secret = models.CharField(max_length=64, blank=True, editable=False)
    two_step_enabled_at = models.DateTimeField(null=True, blank=True, editable=False)
    two_step_last_step = models.BigIntegerField(default=0, editable=False)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS: list[str] = []

    objects = UserManager()

    def __str__(self) -> str:
        return self.get_full_name() or self.email

    @property
    def two_step_enabled(self) -> bool:
        return bool(self.two_step_secret and self.two_step_enabled_at)

    @property
    def two_step_required(self) -> bool:
        """Anyone holding a senior role in any school must use two-step."""
        return any(m.needs_two_step for m in self.memberships.filter(is_active=True))

    def turn_off_two_step(self):
        self.two_step_secret = ""
        self.two_step_enabled_at = None
        self.two_step_last_step = 0
        self.save(update_fields=["two_step_secret", "two_step_enabled_at", "two_step_last_step"])
        self.recovery_codes.all().delete()


def _hash_code(code: str) -> str:
    # Recovery codes are long and random, so a plain hash is enough.
    return hashlib.sha256(code.replace("-", "").lower().encode()).hexdigest()


class RecoveryCode(models.Model):
    """One-time codes for when the phone with the authenticator is lost."""

    ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="recovery_codes")
    code_hash = models.CharField(max_length=64)
    used_at = models.DateTimeField(null=True, blank=True)

    @classmethod
    def replace_for(cls, user: User, count: int = 10) -> list[str]:
        """New codes for the user, shown once; any old ones stop working."""
        codes = []
        for _ in range(count):
            raw = "".join(secrets.choice(cls.ALPHABET) for _ in range(10))
            codes.append(f"{raw[:5]}-{raw[5:]}")
        with transaction.atomic():
            cls.objects.filter(user=user).delete()
            cls.objects.bulk_create(cls(user=user, code_hash=_hash_code(c)) for c in codes)
        return codes

    @classmethod
    def use(cls, user: User, code: str) -> bool:
        cleaned = "".join(ch for ch in code if ch.isalnum())
        if len(cleaned) != 10:
            return False
        return bool(
            cls.objects.filter(user=user, code_hash=_hash_code(cleaned), used_at__isnull=True)
            .update(used_at=timezone.now())
        )
