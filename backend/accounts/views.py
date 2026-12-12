"""
Sign-in, two-step verification and passwords.

Flow: POST sign-in with email and password. If the person uses two-step,
the reply is {"step": "two_step"} and they are not signed in yet; POST the
6-digit code (or a recovery code) to two-step to finish. GET me tells the
app who is signed in and what they may do.
"""

import time

from django.conf import settings
from django.contrib.auth import authenticate, login, logout, password_validation, update_session_auth_hash
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.log import client_ip, record
from audit.models import AuditEvent
from people.models import Staff
from plans.access import summary as plan_summary
from schools.models import Membership
from schools.permissions import capabilities_for
from schools.roles import names as role_names

from . import limits, totp
from .models import RecoveryCode, User

SECURITY = AuditEvent.Area.SECURITY
PENDING_SECONDS = 5 * 60
MAX_CODE_TRIES = 5


def error(message: str, code: str, http=status.HTTP_400_BAD_REQUEST):
    return Response({"detail": message, "code": code}, status=http)


def me_payload(request) -> dict:
    user = request.user
    memberships = Membership.objects.filter(user=user, is_active=True).select_related("school")
    return {
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "must_change_password": user.must_change_password,
        "two_step_enabled": user.two_step_enabled,
        "two_step_required": any(m.needs_two_step for m in memberships),
        "schools": [
            {
                "name": m.school.name,
                "subdomain": m.school.subdomain,
                "id_code": m.school.id_code,
                "web_address": m.school.web_address,
                "roles": m.roles,
                "role_names": role_names(m.school, m.roles),
            }
            for m in memberships
        ],
        "school": request.school.subdomain if getattr(request, "school", None) else None,
        "roles": list(getattr(request, "roles", [])),
        "role_names": role_names(request.school, request.roles) if getattr(request, "school", None) else [],
        "capabilities": capabilities_for(request),
        "plan": plan_summary(request.school) if getattr(request, "school", None) else None,
    }


def finish_sign_in(request, user: User, how: str):
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    request.session.pop("pending_user", None)
    request.session.pop("pending_until", None)
    request.session.pop("pending_tries", None)
    limits.clear(user.email)
    # First sign-in of invited staff makes them active.
    Staff.objects.filter(user=user, status=Staff.Status.INVITED).update(status=Staff.Status.ACTIVE)
    # Membership for this school, now that the person is known.
    tenant = getattr(request, "tenant", None)
    if tenant is not None:
        m = Membership.objects.filter(user=user, school=tenant, is_active=True).first()
        if m is not None:
            request.school, request.roles = tenant, list(m.roles)
    record(request, "auth.sign_in", f"Signed in{how}", area=SECURITY, actor=user)
    return Response(me_payload(request))


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    """Call once when the app loads: sets the csrftoken cookie, which the app
    sends back in the X-CSRFToken header on every change."""

    permission_classes = [AllowAny]

    def get(self, request):
        return Response({"ok": True})


@method_decorator(csrf_protect, name="dispatch")
class SignInView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        password = str(request.data.get("password", ""))
        ip = client_ip(request)
        if not email or not password:
            return error("Enter your email and password.", "missing")
        if limits.blocked(email, ip):
            return error("Too many tries. Please wait 15 minutes and try again.", "too_many_tries",
                         status.HTTP_429_TOO_MANY_REQUESTS)

        user = authenticate(request, email=email, password=password)
        if user is None:
            limits.failed(email, ip)
            record(request, "auth.sign_in_failed", f"Wrong password for {email}", area=SECURITY)
            return error("That email and password don't match.", "wrong_password")

        if user.two_step_enabled:
            request.session.cycle_key()
            request.session["pending_user"] = user.pk
            request.session["pending_until"] = time.time() + PENDING_SECONDS
            request.session["pending_tries"] = 0
            return Response({"step": "two_step"})
        return finish_sign_in(request, user, "")


@method_decorator(csrf_protect, name="dispatch")
class TwoStepView(APIView):
    """Finish signing in with an authenticator code or a recovery code."""

    permission_classes = [AllowAny]

    def post(self, request):
        session = request.session
        user_id, until = session.get("pending_user"), session.get("pending_until", 0)
        if not user_id or time.time() > until:
            return error("Please sign in again.", "sign_in_again")
        user = User.objects.filter(pk=user_id, is_active=True).first()
        if user is None or not user.two_step_enabled:
            return error("Please sign in again.", "sign_in_again")

        code = str(request.data.get("code", "")).strip()
        step = totp.verify(user.two_step_secret, code, user.two_step_last_step)
        if step is not None:
            user.two_step_last_step = step
            user.save(update_fields=["two_step_last_step"])
            return finish_sign_in(request, user, " with two-step verification")
        if RecoveryCode.use(user, code):
            left = user.recovery_codes.filter(used_at__isnull=True).count()
            record(request, "auth.recovery_code_used", f"Used a recovery code ({left} left)", area=SECURITY, actor=user)
            return finish_sign_in(request, user, " with a recovery code")

        session["pending_tries"] = session.get("pending_tries", 0) + 1
        record(request, "auth.two_step_failed", f"Wrong two-step code for {user.email}", area=SECURITY, actor=user)
        if session["pending_tries"] >= MAX_CODE_TRIES:
            session.flush()
            return error("Too many wrong codes. Please sign in again.", "sign_in_again")
        return error("That code isn't right. Check your authenticator app and try again.", "wrong_code")


class SignOutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        if request.user.is_authenticated:
            record(request, "auth.sign_out", "Signed out", area=SECURITY)
        logout(request)
        return Response({"ok": True})


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(me_payload(request))


class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        current = str(request.data.get("current_password", ""))
        new = str(request.data.get("new_password", ""))
        if not user.check_password(current):
            return error("Your current password isn't right.", "wrong_password")
        if new == current:
            return error("Choose a password you haven't just used.", "same_password")
        try:
            password_validation.validate_password(new, user)
        except ValidationError as exc:
            return Response({"detail": " ".join(exc.messages), "code": "weak_password"}, status=400)
        user.set_password(new)
        user.must_change_password = False
        user.save(update_fields=["password", "must_change_password"])
        update_session_auth_hash(request, user)  # stay signed in here; other devices are signed out
        record(request, "auth.password_changed", "Changed their password", area=SECURITY)
        return Response(me_payload(request))


class TwoStepSetupView(APIView):
    """Step 1: a new secret for the authenticator app (shown as a QR code).
    Nothing changes until it is confirmed with a code."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if user.two_step_enabled:
            return error("Two-step verification is already on.", "already_on")
        secret = totp.new_secret()
        request.session["two_step_new_secret"] = secret
        return Response({"secret": secret, "setup_uri": totp.setup_uri(secret, user.email)})


class TwoStepConfirmView(APIView):
    """Step 2: the first code from the app turns two-step on, and the
    recovery codes are shown once."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        secret = request.session.get("two_step_new_secret")
        if not secret:
            return error("Start the setup again.", "start_again")
        step = totp.verify(secret, str(request.data.get("code", "")))
        if step is None:
            return error("That code isn't right. Check the time on your phone and try again.", "wrong_code")
        user.two_step_secret = secret
        user.two_step_enabled_at = timezone.now()
        user.two_step_last_step = step
        user.save(update_fields=["two_step_secret", "two_step_enabled_at", "two_step_last_step"])
        del request.session["two_step_new_secret"]
        codes = RecoveryCode.replace_for(user)
        record(request, "auth.two_step_on", "Turned on two-step verification", area=SECURITY)
        return Response({"recovery_codes": codes, "me": me_payload(request)})


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetView(APIView):
    """Emails a reset link. Always gives the same answer, so it can't be used
    to find out who has an account."""

    permission_classes = [AllowAny]

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        ip = client_ip(request) or "unknown"
        if limits.hit("reset-ip", ip, 20) or (email and limits.hit("reset-email", email, 3, 60 * 60)):
            return error("Too many requests. Please try again later.", "too_many_tries", status.HTTP_429_TOO_MANY_REQUESTS)
        user = User.objects.filter(email=email, is_active=True).first() if email else None
        if user is not None and user.has_usable_password():
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            link = f"{settings.FRONTEND_URL}/reset-password?uid={uid}&token={token}"
            send_mail(
                "Reset your EduOS password",
                f"Someone asked to reset the password for {email}.\n\n"
                f"To choose a new password, open this link within 1 hour:\n{link}\n\n"
                "If that wasn't you, ignore this email; your password stays the same.",
                None,
                [email],
            )
            record(request, "auth.reset_requested", "Asked for a password reset link", area=SECURITY, actor=user)
        return Response({"detail": "If that email has an account, a reset link is on its way."})


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        try:
            pk = force_str(urlsafe_base64_decode(str(request.data.get("uid", ""))))
            user = User.objects.get(pk=pk, is_active=True)
        except (ValueError, TypeError, OverflowError, User.DoesNotExist):
            user = None
        if user is None or not default_token_generator.check_token(user, str(request.data.get("token", ""))):
            return error("This link has expired or was already used. Ask for a new one.", "bad_link")
        new = str(request.data.get("new_password", ""))
        try:
            password_validation.validate_password(new, user)
        except ValidationError as exc:
            return Response({"detail": " ".join(exc.messages), "code": "weak_password"}, status=400)
        user.set_password(new)  # also makes the link unusable and signs out other devices
        user.must_change_password = False
        user.save(update_fields=["password", "must_change_password"])
        limits.clear(user.email)
        record(request, "auth.password_reset", "Reset their password with an email link", area=SECURITY, actor=user)
        return Response({"detail": "Password changed. You can sign in now."})
