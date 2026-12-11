"""
Everything that changes money goes through here, so the rules hold
whichever screen (or Paystack, later) starts it, and every change is in
the audit log.
"""

from collections import defaultdict
from datetime import date

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import F, IntegerField, OuterRef, Q, Subquery, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone

from audit.log import record
from audit.models import AuditEvent
from people.models import Enrolment, Guardian, Student, StudentGuardian

from .models import Allocation, FeeItem, FeeRate, Invoice, InvoiceLine, Payment
from .money import naira

MONEY = AuditEvent.Area.MONEY


def _sum(qs):
    return Coalesce(Subquery(qs.annotate(s=Sum("amount")).values("s")[:1], output_field=IntegerField()), Value(0))


def with_balances(invoices):
    """Adds charges, discounts, paid and balance to each invoice, in one query."""
    lines = InvoiceLine.objects.filter(invoice=OuterRef("pk")).values("invoice")
    paid = Allocation.objects.filter(invoice=OuterRef("pk"), payment__status=Payment.Status.CONFIRMED).values("invoice")
    return invoices.annotate(
        charges=_sum(lines.filter(kind=InvoiceLine.Kind.CHARGE)),
        discounts=_sum(lines.filter(kind=InvoiceLine.Kind.DISCOUNT, approved_at__isnull=False)),
        paid_amount=_sum(paid),
    ).annotate(balance_due=F("charges") - F("discounts") - F("paid_amount"))


def open_invoices(payer: Guardian):
    """The family's issued bills that still owe something, oldest due first."""
    return (with_balances(Invoice.objects.filter(payer=payer, status=Invoice.Status.ISSUED))
            .filter(balance_due__gt=0).order_by(F("due_on").asc(nulls_last=True), "created_at", "pk"))


def family_credit(payer: Guardian) -> int:
    """Money the family has paid that isn't on any bill yet."""
    paid = Payment.objects.filter(payer=payer, status=Payment.Status.CONFIRMED).aggregate(s=Sum("amount"))["s"] or 0
    used = Allocation.objects.filter(payment__payer=payer, payment__status=Payment.Status.CONFIRMED).aggregate(s=Sum("amount"))["s"] or 0
    return paid - used


def family_owing(payer: Guardian) -> int:
    return sum(i.balance_due for i in open_invoices(payer))


def _allocate(payment: Payment, invoices=None) -> int:
    """Spread what's left of a payment over open bills. Returns kobo used."""
    left = payment.unallocated
    used = 0
    targets = invoices if invoices is not None else open_invoices(payment.payer)
    for invoice in targets:
        if left <= 0:
            break
        take = min(left, invoice.balance_due)
        if take <= 0:
            continue
        allocation, created = Allocation.objects.get_or_create(
            school=payment.school, payment=payment, invoice=invoice, defaults={"amount": take})
        if not created:
            Allocation.objects.filter(pk=allocation.pk).update(amount=F("amount") + take)
        left -= take
        used += take
    return used


def apply_credit(payer: Guardian) -> int:
    """Use any credit the family has on their open bills, oldest payment first."""
    used = 0
    payments = Payment.objects.filter(payer=payer, status=Payment.Status.CONFIRMED).order_by("paid_at", "pk")
    for payment in payments:
        if payment.unallocated > 0:
            used += _allocate(payment)
    return used


def _lock_family(payer: Guardian):
    # Two payments for one family at once (two bursars, or a Paystack notice
    # and a bursar) must not both fill the same bill. Lock the family first.
    Guardian.objects.select_for_update().filter(pk=payer.pk).first()


def rate_for(term, fee_item: FeeItem, class_arm) -> FeeRate | None:
    """Class arm price, else level price, else whole-school price."""
    rates = FeeRate.objects.filter(term=term, fee_item=fee_item)
    return (rates.filter(class_arm=class_arm).first()
            or rates.filter(level=class_arm.level_id, class_arm__isnull=True).first()
            or rates.filter(level__isnull=True, class_arm__isnull=True).first())


def paying_guardian(student: Student) -> Guardian | None:
    links = StudentGuardian.objects.filter(student=student, pays_fees=True).select_related("guardian")
    link = links.filter(is_primary=True).first() or links.order_by("pk").first()
    return link.guardian if link else None


@transaction.atomic
def bill_term(request, term, class_arms=None) -> dict:
    """Make the term bill for every active student enrolled this session
    (or only in the given class arms). Safe to run again: students already
    billed are skipped. Family credit is used straight away."""
    school = term.school
    enrolments = (Enrolment.objects.filter(school=school, session=term.session_id, student__status=Student.Status.ACTIVE)
                  .select_related("student", "class_arm__level"))
    if class_arms is not None:
        enrolments = enrolments.filter(class_arm__in=class_arms)
    items = list(FeeItem.objects.filter(school=school, is_active=True, is_optional=False))
    already = set(Invoice.objects.filter(term=term, kind=Invoice.Kind.TERM).values_list("student_id", flat=True))

    billed, skipped, no_prices, total = 0, 0, [], 0
    payers = set()
    prices: dict = {}  # one price lookup per class arm, not per student
    for enrolment in enrolments:
        student = enrolment.student
        if student.pk in already:
            skipped += 1
            continue
        arm = enrolment.class_arm
        if arm.pk not in prices:
            prices[arm.pk] = [(item, rate) for item in items if (rate := rate_for(term, item, arm))]
        lines = prices[arm.pk]
        if not lines:
            no_prices.append(student.full_name)
            continue
        payer = paying_guardian(student)
        invoice = Invoice.objects.create(school=school, student=student, term=term, payer=payer,
                                         due_on=term.fees_due_on, kind=Invoice.Kind.TERM)
        InvoiceLine.objects.bulk_create(
            InvoiceLine(school=school, invoice=invoice, fee_item=item, description=item.name, amount=rate.amount)
            for item, rate in lines)
        billed += 1
        total += sum(rate.amount for _, rate in lines)
        if payer is not None:
            payers.add(payer)
    for payer in payers:
        apply_credit(payer)
    if billed:
        record(request, "fees.term_billed", f"Billed {billed} students for {term}, {naira(total)} in all",
               area=MONEY, school=school, target=term)
    return {"billed": billed, "skipped": skipped, "no_prices": no_prices, "total": total}


class DuplicateReference(ValidationError):
    pass


def record_payment(request, payer: Guardian, amount: int, method: str, *, reference: str = "",
                   paid_at=None, note: str = "", invoices=None) -> tuple[Payment, bool]:
    """Record money received and put it on the family's bills, oldest first.
    Returns (payment, created). A reference already recorded for this school
    returns the first payment instead of paying twice."""
    if amount <= 0:
        raise ValidationError("The amount must be more than ₦0.")
    if method not in Payment.Method.values:
        raise ValidationError("Unknown payment method.")
    reference = reference.strip()
    if reference:
        existing = Payment.objects.filter(school=payer.school, reference=reference).first()
        if existing is not None:
            if existing.payer_id == payer.pk and existing.amount == amount:
                return existing, False
            raise DuplicateReference(f"Reference {reference} is already on receipt {existing.receipt_number}.")
    try:
        with transaction.atomic():
            _lock_family(payer)
            payment = Payment.objects.create(
                school=payer.school, payer=payer, amount=amount, method=method, reference=reference,
                paid_at=paid_at or timezone.now(), note=note,
                recorded_by=request.user if request is not None and request.user.is_authenticated else None,
            )
            targets = None
            if invoices is not None:
                ids = [i.pk for i in invoices]
                targets = with_balances(Invoice.objects.filter(pk__in=ids, payer=payer, status=Invoice.Status.ISSUED)
                                        ).filter(balance_due__gt=0).order_by("due_on", "created_at")
            _allocate(payment, targets)
    except IntegrityError:
        # The same reference arrived twice at the same moment; keep the first.
        existing = Payment.objects.filter(school=payer.school, reference=reference).first()
        if reference and existing is not None:
            return existing, False
        raise
    owing = family_owing(payer)
    record(request, "fees.payment_recorded",
           f"Recorded {naira(amount)} from {payer} by {payment.get_method_display()}, receipt {payment.receipt_number}",
           area=MONEY, school=payer.school, target=payment, after=naira(amount))
    payment.owing_after = owing
    return payment, True


@transaction.atomic
def reverse_payment(request, payment: Payment, reason: str) -> Payment:
    """For a payment recorded by mistake or a bounced transfer. The receipt
    stays on record, marked reversed, and the bills owe again."""
    if not reason.strip():
        raise ValidationError("Say why the payment is being reversed.")
    if payment.status == Payment.Status.REVERSED:
        raise ValidationError("That payment is already reversed.")
    _lock_family(payment.payer)
    Payment.objects.filter(pk=payment.pk).update(
        status=Payment.Status.REVERSED, reversed_at=timezone.now(), reversal_reason=reason.strip(),
        reversed_by=request.user if request is not None and request.user.is_authenticated else None)
    payment.refresh_from_db()
    record(request, "fees.payment_reversed", f"Reversed receipt {payment.receipt_number} ({naira(payment.amount)}): {reason}",
           area=MONEY, school=payment.school, target=payment, before=naira(payment.amount), after="Reversed")
    return payment


def _release_overpaid(invoice: Invoice):
    """If a bill now has more paid on it than it costs (after a discount or a
    cancellation), move the extra back to the family's credit."""
    total = 0 if invoice.status == Invoice.Status.CANCELLED else invoice.total
    extra = invoice.paid - total
    for allocation in invoice.allocations.filter(payment__status=Payment.Status.CONFIRMED).order_by("-pk"):
        if extra <= 0:
            break
        if allocation.amount <= extra:
            extra -= allocation.amount
            allocation.delete()
        else:
            Allocation.objects.filter(pk=allocation.pk).update(amount=F("amount") - extra)
            extra = 0


@transaction.atomic
def request_discount(request, invoice: Invoice, *, reason: str, amount: int | None = None,
                     percent: float | None = None, of_item: FeeItem | None = None) -> InvoiceLine:
    """Ask for a discount (e.g. 10% sibling discount on tuition). It doesn't
    count until someone else approves it."""
    if not reason.strip():
        raise ValidationError("Say why the discount is given.")
    if (amount is None) == (percent is None):
        raise ValidationError("Give either an amount or a percentage.")
    if percent is not None:
        if not 0 < percent <= 100:
            raise ValidationError("The percentage must be between 0 and 100.")
        base = invoice.lines.filter(kind=InvoiceLine.Kind.CHARGE)
        if of_item is not None:
            base = base.filter(fee_item=of_item)
        base_total = base.aggregate(s=Sum("amount"))["s"] or 0
        amount = round(base_total * percent / 100)
        label = f"{percent:g}% off {of_item or 'the bill'}"
    else:
        label = "Discount"
    if amount <= 0:
        raise ValidationError("The discount comes to ₦0.")
    if amount > invoice.total:
        raise ValidationError("The discount is more than the bill.")
    line = InvoiceLine.objects.create(
        school=invoice.school, invoice=invoice, kind=InvoiceLine.Kind.DISCOUNT, description=label, amount=amount,
        fee_item=of_item, reason=reason.strip(),
        requested_by=request.user if request is not None and request.user.is_authenticated else None)
    record(request, "fees.discount_requested", f"Asked for {label} ({naira(amount)}) on {invoice.number}: {reason}",
           area=MONEY, school=invoice.school, target=invoice)
    return line


@transaction.atomic
def approve_discount(request, line: InvoiceLine) -> InvoiceLine:
    if line.kind != InvoiceLine.Kind.DISCOUNT:
        raise ValidationError("That line isn't a discount.")
    if line.approved_at is not None:
        raise ValidationError("That discount is already approved.")
    approver = request.user if request is not None and request.user.is_authenticated else None
    if approver is None:
        raise ValidationError("Sign in to approve a discount.")
    if line.requested_by_id == approver.pk:
        raise ValidationError("Someone other than the person who asked must approve it.")
    if line.invoice.payer_id:
        _lock_family(line.invoice.payer)
    before = line.invoice.total
    InvoiceLine.objects.filter(pk=line.pk).update(approved_by=approver, approved_at=timezone.now())
    line.refresh_from_db()
    _release_overpaid(line.invoice)
    record(request, "fees.discount_approved", f"Approved {line.description} on {line.invoice.number}",
           area=MONEY, school=line.school, target=line.invoice, before=naira(before), after=naira(line.invoice.total))
    return line


@transaction.atomic
def cancel_invoice(request, invoice: Invoice, reason: str) -> Invoice:
    """A bill made in error, or a student who left before term. Anything
    paid on it goes back to the family's credit."""
    if not reason.strip():
        raise ValidationError("Say why the bill is being cancelled.")
    if invoice.status == Invoice.Status.CANCELLED:
        raise ValidationError("That bill is already cancelled.")
    if invoice.payer_id:
        _lock_family(invoice.payer)
    total = invoice.total
    Invoice.objects.filter(pk=invoice.pk).update(status=Invoice.Status.CANCELLED, note=reason.strip()[:255])
    invoice.refresh_from_db()
    _release_overpaid(invoice)
    if invoice.payer_id:
        apply_credit(invoice.payer)
    record(request, "fees.invoice_cancelled", f"Cancelled bill {invoice.number} ({naira(total)}): {reason}",
           area=MONEY, school=invoice.school, target=invoice, before=naira(total), after="Cancelled")
    return invoice


def debtors(school, term=None, today: date | None = None) -> list[dict]:
    """The debtors list: one row per family that owes, most owed first.
    Shaped like the Fees page (family, phone, children, billed, owing, days
    late, part paid or nothing paid)."""
    today = today or timezone.localdate()
    invoices = Invoice.objects.filter(school=school, status=Invoice.Status.ISSUED)
    if term is not None:
        invoices = invoices.filter(term=term)
    invoices = with_balances(invoices).select_related("student", "payer", "term")

    rows: dict = defaultdict(lambda: {"billed": 0, "owing": 0, "paid": 0, "days_late": 0, "students": {}})
    for inv in invoices:
        key = ("payer", inv.payer_id) if inv.payer_id else ("student", inv.student_id)
        row = rows[key]
        row["payer"], row["student"] = inv.payer, inv.student
        row["billed"] += inv.charges - inv.discounts
        row["owing"] += max(inv.balance_due, 0)
        row["paid"] += inv.paid_amount
        if inv.balance_due > 0 and inv.due_on and today > inv.due_on:
            row["days_late"] = max(row["days_late"], (today - inv.due_on).days)
        row["students"][inv.student_id] = (inv.student, inv.term.session_id)

    # Each child's class this session, for "Emeka · SS2 Science".
    classes = {}
    wanted = {(sid, sess) for r in rows.values() for sid, (_, sess) in r["students"].items()}
    if wanted:
        q = Q()
        for sid, sess in wanted:
            q |= Q(student_id=sid, session_id=sess)
        for e in Enrolment.objects.filter(q).select_related("class_arm__level"):
            classes[(e.student_id, e.session_id)] = str(e.class_arm)

    out = []
    for (kind, pk), row in rows.items():
        if row["owing"] <= 0:
            continue
        payer = row["payer"] if kind == "payer" else None
        children = [f"{s.first_name} · {classes.get((sid, sess), 'No class')}" for sid, (s, sess) in row["students"].items()]
        out.append({
            "id": payer.parent_id if payer else row["student"].admission_number,
            "family": family_name(payer) if payer else f"{row['student'].full_name} (no payer set)",
            "phone": payer.phone if payer else "",
            "children": ", ".join(children),
            "billed": row["billed"],
            "owing": row["owing"],
            "days_late": row["days_late"],
            "status": "part" if row["paid"] > 0 else "none",
        })
    out.sort(key=lambda r: (-r["owing"], r["family"]))
    return out


def family_name(guardian: Guardian) -> str:
    """'Chioma Okeke' -> 'Okeke family'"""
    parts = guardian.full_name.split()
    return f"{parts[-1]} family" if parts else str(guardian)
