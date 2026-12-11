"""
Online fee payments with Paystack.

  start_payment   makes a Paystack payment link for a bill
  settle          records a confirmed Paystack payment, exactly once; used by
                  the webhook, the parent's return page and the reconciliation,
                  whichever comes first
  reconcile       asks Paystack for recent successful payments and settles
                  any whose webhook never arrived
"""

import hashlib
import json
import secrets
from datetime import datetime, timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from audit.log import record
from audit.models import AuditEvent

from . import paystack
from .money import naira
from .models import Invoice, PaystackCharge, PaystackEvent
from .services import apply_credit, record_payment, with_balances

MONEY = AuditEvent.Area.MONEY
MINIMUM = 10_000  # ₦100


class NotReady(ValidationError):
    pass


def placeholder_email(guardian) -> str:
    """Paystack needs an email. Many parents have none, so they get an
    address on EduOS's domain; Paystack's receipt email is then not sent to
    them, but the school's receipt still is (by SMS or WhatsApp, later)."""
    return f"{guardian.parent_id.lower()}@parents.{settings.EDUOS_ROOT_DOMAIN}"


def start_payment(request, invoice: Invoice, amount: int | None = None) -> PaystackCharge:
    school = invoice.school
    if not paystack.configured():
        raise NotReady("Online payments aren't set up on this server yet.")
    if not school.paystack_subaccount:
        raise NotReady("This school's bank account isn't connected to Paystack yet. Contact EduOS to set it up.")
    if invoice.status != Invoice.Status.ISSUED:
        raise ValidationError("This bill isn't open for payment.")
    if invoice.payer_id is None:
        raise ValidationError("Set who pays this bill first.")
    balance = with_balances(Invoice.objects.filter(pk=invoice.pk)).get().balance_due
    if balance <= 0:
        raise ValidationError("This bill is already paid.")
    amount = balance if amount is None else amount
    if amount < MINIMUM:
        raise ValidationError("The least that can be paid online is ₦100.")
    if amount > balance:
        raise ValidationError(f"That's more than the {naira(balance)} left on this bill.")

    payer = invoice.payer
    email = payer.email or placeholder_email(payer)
    reference = f"{school.id_code}-PS-{secrets.token_hex(6).upper()}"
    data = paystack.initialize(
        email=email, amount=amount, reference=reference,
        callback_url=f"{settings.FRONTEND_URL}/pay/done",
        metadata={"school": school.subdomain, "invoice": invoice.number, "parent_id": payer.parent_id,
                  "student": invoice.student.full_name,
                  "custom_fields": [
                      {"display_name": "School", "variable_name": "school", "value": school.name},
                      {"display_name": "Student", "variable_name": "student", "value": invoice.student.full_name},
                      {"display_name": "Bill", "variable_name": "bill", "value": invoice.number},
                  ]},
        subaccount=school.paystack_subaccount, bearer=settings.PAYSTACK_BEARER,
    )
    charge = PaystackCharge.objects.create(
        school=school, reference=reference, invoice=invoice, payer=payer, amount=amount, email=email,
        authorization_url=data["authorization_url"],
        created_by=request.user if request is not None and request.user.is_authenticated else None,
    )
    record(request, "fees.paystack_link", f"Made a Paystack link for {naira(amount)} on {invoice.number}",
           area=MONEY, school=school, target=invoice)
    return charge


def _paid_at(value) -> datetime:
    if not value:
        return timezone.now()
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return timezone.now()


def settle(reference: str, data: dict) -> PaystackCharge | None:
    """Record what Paystack says about one of our payments. Safe to call any
    number of times for the same reference."""
    with transaction.atomic():
        charge = PaystackCharge.objects.select_for_update().select_related("invoice", "payer", "school") \
            .filter(reference=reference).first()
        if charge is None:
            return None
        if charge.payment_id is not None:
            return charge  # already recorded

        status = data.get("status")
        if status in ("failed", "abandoned", "reversed"):
            charge.status = PaystackCharge.Status.ABANDONED if status == "abandoned" else PaystackCharge.Status.FAILED
            charge.save(update_fields=["status", "updated_at"])
            return charge
        if status != "success":
            return charge  # still in progress

        problems = []
        if data.get("currency", "NGN") != "NGN":
            charge.problem = f"Paid in {data.get('currency')}, not naira. Not recorded; please check with Paystack."
            charge.save(update_fields=["problem", "updated_at"])
            return charge
        amount = int(data.get("amount") or 0)
        if amount <= 0:
            charge.problem = "Paystack reported ₦0."
            charge.save(update_fields=["problem", "updated_at"])
            return charge
        if amount != charge.amount:
            problems.append(f"Asked for {naira(charge.amount)}, paid {naira(amount)}.")

        # Money really arrived, so it is always recorded: what doesn't fit
        # the bill (already paid in cash meanwhile) becomes family credit.
        payment, _ = record_payment(None, charge.payer, amount, "paystack", reference=reference,
                                    paid_at=_paid_at(data.get("paid_at") or data.get("paidAt")),
                                    note=f"Paystack {data.get('channel', '')}".strip(), invoices=[charge.invoice])
        apply_credit(charge.payer)
        charge.status = PaystackCharge.Status.SUCCESS
        charge.payment = payment
        charge.paid_at = payment.paid_at
        charge.channel = str(data.get("channel", ""))[:30]
        charge.paystack_fees = data.get("fees") if isinstance(data.get("fees"), int) else None
        charge.problem = " ".join(problems)[:255]
        charge.save()
    record(None, "fees.paystack_paid", f"Paystack payment of {naira(amount)} for {charge.invoice.number}, "
           f"receipt {payment.receipt_number}", area=MONEY, school=charge.school, target=payment, after=naira(amount))
    return charge


def handle_webhook(raw_body: bytes) -> str:
    """Store the notice, then act on it. Returns what happened, for the log."""
    body = json.loads(raw_body.decode())
    event = str(body.get("event", ""))
    data = body.get("data") or {}
    reference = str(data.get("reference", ""))[:60]
    try:
        with transaction.atomic():
            stored = PaystackEvent.objects.create(body_hash=hashlib.sha256(raw_body).hexdigest(), event=event[:60],
                                                  reference=reference, body=body)
    except IntegrityError:
        return "Already received."
    if event != "charge.success" or not reference:
        outcome = f"Ignored {event}."
    else:
        # Confirm with Paystack directly rather than trusting the notice alone.
        try:
            confirmed = paystack.verify(reference)
        except paystack.PaystackError:
            confirmed = data  # the signature already proved it came from Paystack
        charge = settle(reference, confirmed)
        outcome = "Not one of ours." if charge is None else f"{charge.get_status_display()}."
    PaystackEvent.objects.filter(pk=stored.pk).update(outcome=outcome)
    return outcome


def check(reference: str) -> PaystackCharge | None:
    """For the parent's return page: ask Paystack now instead of waiting for
    the webhook."""
    if not PaystackCharge.objects.filter(reference=reference).exists():
        return None
    return settle(reference, paystack.verify(reference))


def reconcile(hours: int = 48) -> dict:
    """Settle any successful Paystack payment we haven't recorded, and mark
    links nobody finished as not completed."""
    now = timezone.now()
    found = paystack.successful_transactions((now - timedelta(hours=hours)).isoformat(), now.isoformat())
    settled, unknown = 0, []
    waiting = set(PaystackCharge.objects.filter(payment__isnull=True).values_list("reference", flat=True))
    for tx in found:
        ref = str(tx.get("reference", ""))
        if ref in waiting:
            charge = settle(ref, tx)
            if charge is not None and charge.payment_id:
                settled += 1
        elif not PaystackCharge.objects.filter(reference=ref).exists():
            unknown.append(ref)
    stale = PaystackCharge.objects.filter(status=PaystackCharge.Status.STARTED, created_at__lt=now - timedelta(hours=24)) \
        .update(status=PaystackCharge.Status.ABANDONED)
    return {"checked": len(found), "settled": settled, "not_ours": unknown, "marked_not_completed": stale}
