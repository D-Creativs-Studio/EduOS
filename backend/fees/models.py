"""
School fees: what is charged, who owes it, and what has been paid.

  FeeItem         a kind of charge: Tuition, Development levy, Lab fee
  FeeRate         how much an item costs in a term, for the whole school,
                  one level (JSS1) or one class arm (SS1 Science)
  Invoice         a student's bill for a term, made of InvoiceLines
  InvoiceLine     a charge or a discount; discounts count once approved
  Payment         money received from a family, with a receipt number;
                  never deleted, only reversed
  Allocation      how much of a payment went to which invoice; anything
                  not allocated is the family's credit

All amounts are in kobo (see money.py).
"""

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q, Sum
from django.utils import timezone

from schools.models import TenantModel


class FeeItem(TenantModel):
    name = models.CharField(max_length=80)
    is_optional = models.BooleanField(default=False, help_text="Only billed to students who take it, e.g. school bus.")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name"]
        constraints = [models.UniqueConstraint(fields=["school", "name"], name="unique_fee_item_name")]

    def __str__(self) -> str:
        return self.name


class FeeRate(TenantModel):
    """The price of an item for a term. A class arm rate beats a level rate,
    which beats a whole-school rate."""

    term = models.ForeignKey("academics.Term", on_delete=models.CASCADE, related_name="fee_rates")
    fee_item = models.ForeignKey(FeeItem, on_delete=models.PROTECT, related_name="rates")
    level = models.ForeignKey("academics.Level", on_delete=models.CASCADE, null=True, blank=True, related_name="fee_rates")
    class_arm = models.ForeignKey("academics.ClassArm", on_delete=models.CASCADE, null=True, blank=True, related_name="fee_rates")
    amount = models.BigIntegerField(help_text="In kobo.")

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="fee_rate_positive"),
            models.CheckConstraint(condition=Q(level__isnull=True) | Q(class_arm__isnull=True), name="fee_rate_one_scope"),
        ]

    def __str__(self) -> str:
        return f"{self.fee_item} ({self.scope}): {self.amount}"

    @property
    def scope(self) -> str:
        return str(self.class_arm or self.level or "Whole school")

    def save(self, *args, **kwargs):
        # One rate per item, term and scope. Checked here because databases
        # treat empty scopes as all different in a unique constraint.
        clash = FeeRate.objects.filter(term=self.term_id, fee_item=self.fee_item_id,
                                       level=self.level_id, class_arm=self.class_arm_id).exclude(pk=self.pk)
        if clash.exists():
            raise ValidationError(f"{self.fee_item} already has a price for {self.scope} this term.")
        super().save(*args, **kwargs)


class Invoice(TenantModel):
    class Kind(models.TextChoices):
        TERM = "term", "Term fees"
        EXTRA = "extra", "Extra charge"  # excursion, replacement uniform, ...

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        ISSUED = "issued", "Issued"
        CANCELLED = "cancelled", "Cancelled"

    number = models.CharField(max_length=20, unique=True, editable=False, help_text="e.g. AES-INV-00042")
    student = models.ForeignKey("people.Student", on_delete=models.PROTECT, related_name="invoices")
    term = models.ForeignKey("academics.Term", on_delete=models.PROTECT, related_name="invoices")
    payer = models.ForeignKey("people.Guardian", on_delete=models.SET_NULL, null=True, blank=True,
                              related_name="invoices", help_text="The family that pays this bill.")
    kind = models.CharField(max_length=5, choices=Kind.choices, default=Kind.TERM)
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.ISSUED)
    due_on = models.DateField(null=True, blank=True)
    note = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["created_at", "pk"]
        constraints = [
            # One term bill per student per term; extra charges can be many.
            models.UniqueConstraint(fields=["student", "term"], condition=Q(kind="term"), name="one_term_invoice"),
        ]

    def __str__(self) -> str:
        return f"{self.number} · {self.student}"

    def save(self, *args, **kwargs):
        if not self.number:
            self.number = self.school.make_id("invoice")
        super().save(*args, **kwargs)

    @property
    def total(self) -> int:
        """Charges less approved discounts."""
        return invoice_total(self)

    @property
    def paid(self) -> int:
        return self.allocations.filter(payment__status=Payment.Status.CONFIRMED).aggregate(s=Sum("amount"))["s"] or 0

    @property
    def balance(self) -> int:
        return 0 if self.status == self.Status.CANCELLED else self.total - self.paid


def invoice_total(invoice: "Invoice") -> int:
    lines = invoice.lines.all()
    charges = lines.filter(kind=InvoiceLine.Kind.CHARGE).aggregate(s=Sum("amount"))["s"] or 0
    discounts = lines.filter(kind=InvoiceLine.Kind.DISCOUNT, approved_at__isnull=False).aggregate(s=Sum("amount"))["s"] or 0
    return charges - discounts


class InvoiceLine(TenantModel):
    class Kind(models.TextChoices):
        CHARGE = "charge", "Charge"
        DISCOUNT = "discount", "Discount"

    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name="lines")
    kind = models.CharField(max_length=8, choices=Kind.choices, default=Kind.CHARGE)
    fee_item = models.ForeignKey(FeeItem, on_delete=models.PROTECT, null=True, blank=True, related_name="+")
    description = models.CharField(max_length=160)
    amount = models.BigIntegerField(help_text="In kobo, always positive; a discount takes it off.")

    # Discounts (sibling discount, waiver) count only once someone approves them.
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    approved_at = models.DateTimeField(null=True, blank=True)
    reason = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["pk"]
        constraints = [models.CheckConstraint(condition=Q(amount__gt=0), name="invoice_line_positive")]

    def __str__(self) -> str:
        return self.description

    @property
    def counts(self) -> bool:
        return self.kind == self.Kind.CHARGE or self.approved_at is not None


class Payment(TenantModel):
    class Method(models.TextChoices):
        TRANSFER = "transfer", "Bank transfer"
        POS = "pos", "POS"
        CASH = "cash", "Cash"
        CHEQUE = "cheque", "Cheque"
        PAYSTACK = "paystack", "Paystack"

    class Status(models.TextChoices):
        CONFIRMED = "confirmed", "Confirmed"
        REVERSED = "reversed", "Reversed"

    receipt_number = models.CharField(max_length=20, unique=True, editable=False, help_text="e.g. AES-RCT-00042")
    payer = models.ForeignKey("people.Guardian", on_delete=models.PROTECT, related_name="payments")
    amount = models.BigIntegerField(help_text="In kobo.")
    method = models.CharField(max_length=8, choices=Method.choices)
    # Bank or Paystack reference. The same reference is never recorded
    # twice in a school, so a resent Paystack notice can't pay twice.
    reference = models.CharField(max_length=100, blank=True)
    paid_at = models.DateTimeField(default=timezone.now)
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    note = models.CharField(max_length=255, blank=True)

    status = models.CharField(max_length=9, choices=Status.choices, default=Status.CONFIRMED)
    reversed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    reversed_at = models.DateTimeField(null=True, blank=True)
    reversal_reason = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["-paid_at", "-pk"]
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="payment_positive"),
            models.UniqueConstraint(fields=["school", "reference"], condition=~Q(reference=""), name="unique_payment_reference"),
        ]

    def __str__(self) -> str:
        return f"{self.receipt_number} · {self.payer}"

    def save(self, *args, **kwargs):
        if not self.receipt_number:
            self.receipt_number = self.school.make_id("receipt")
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise PermissionError("Payments are never deleted. Reverse it instead.")

    @property
    def allocated(self) -> int:
        return self.allocations.aggregate(s=Sum("amount"))["s"] or 0

    @property
    def unallocated(self) -> int:
        return self.amount - self.allocated


class Allocation(TenantModel):
    payment = models.ForeignKey(Payment, on_delete=models.PROTECT, related_name="allocations")
    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name="allocations")
    amount = models.BigIntegerField(help_text="In kobo.")

    class Meta:
        constraints = [
            models.CheckConstraint(condition=Q(amount__gt=0), name="allocation_positive"),
            models.UniqueConstraint(fields=["payment", "invoice"], name="allocate_once_per_invoice"),
        ]

    def __str__(self) -> str:
        return f"{self.amount} of {self.payment} to {self.invoice}"


class PaystackCharge(TenantModel):
    """A Paystack payment link for a bill. When Paystack confirms it, a
    Payment is recorded (once) and linked here."""

    class Status(models.TextChoices):
        STARTED = "started", "Waiting for the parent"
        SUCCESS = "success", "Paid"
        FAILED = "failed", "Failed"
        ABANDONED = "abandoned", "Not completed"

    reference = models.CharField(max_length=60, unique=True)
    invoice = models.ForeignKey(Invoice, on_delete=models.PROTECT, related_name="paystack_charges")
    payer = models.ForeignKey("people.Guardian", on_delete=models.PROTECT, related_name="paystack_charges")
    amount = models.BigIntegerField(help_text="Asked for, in kobo.")
    email = models.EmailField()
    authorization_url = models.URLField(max_length=300)
    status = models.CharField(max_length=9, choices=Status.choices, default=Status.STARTED)
    payment = models.OneToOneField(Payment, on_delete=models.PROTECT, null=True, blank=True, related_name="paystack_charge")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    paid_at = models.DateTimeField(null=True, blank=True)
    channel = models.CharField(max_length=30, blank=True, help_text="card, bank, ussd, bank_transfer, ...")
    paystack_fees = models.BigIntegerField(null=True, blank=True, help_text="Paystack's charge, in kobo.")
    problem = models.CharField(max_length=255, blank=True, help_text="Anything that needs a person to look.")

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.CheckConstraint(condition=Q(amount__gt=0), name="paystack_charge_positive")]

    def __str__(self) -> str:
        return f"{self.reference} ({self.get_status_display()})"


class PaystackEvent(models.Model):
    """Every webhook Paystack sends, kept as received, so a resent notice is
    recognised and anything odd can be looked into later."""

    body_hash = models.CharField(max_length=64, unique=True)
    event = models.CharField(max_length=60)
    reference = models.CharField(max_length=60, blank=True, db_index=True)
    body = models.JSONField()
    received_at = models.DateTimeField(auto_now_add=True)
    outcome = models.CharField(max_length=255, blank=True)

    class Meta:
        ordering = ["-received_at"]

    def __str__(self) -> str:
        return f"{self.event} {self.reference}"
