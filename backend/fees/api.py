"""
Fees API. All amounts are in kobo (whole numbers): ₦85,000 is 8500000.
"""

from django.core.exceptions import ValidationError
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.response import Response

from academics.api import current_term
from academics.models import ClassArm, Level, Term
from audit.models import AuditEvent
from people.models import Guardian
from schools.api import SchoolField, SchoolViewSet
from schools.permissions import school_permission

from . import services
from .models import FeeItem, FeeRate, Invoice, InvoiceLine, Payment

MONEY = AuditEvent.Area.MONEY


class FeeItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeeItem
        fields = ["id", "name", "is_optional", "is_active"]


class FeeRateSerializer(serializers.ModelSerializer):
    term = SchoolField(queryset=Term.objects.all())
    fee_item = SchoolField(queryset=FeeItem.objects.all())
    level = SchoolField(queryset=Level.objects.all(), allow_null=True, required=False)
    class_arm = SchoolField(queryset=ClassArm.objects.all(), allow_null=True, required=False)
    fee_item_name = serializers.CharField(source="fee_item.name", read_only=True)
    scope = serializers.CharField(read_only=True)
    amount = serializers.IntegerField(min_value=1, help_text="In kobo.")

    class Meta:
        model = FeeRate
        fields = ["id", "term", "fee_item", "fee_item_name", "level", "class_arm", "scope", "amount"]

    def validate(self, data):
        level = data.get("level", getattr(self.instance, "level", None))
        arm = data.get("class_arm", getattr(self.instance, "class_arm", None))
        if level is not None and arm is not None:
            raise serializers.ValidationError("Price it for a level or a class arm, not both.")
        return data


class LineSerializer(serializers.ModelSerializer):
    counts = serializers.BooleanField(read_only=True)

    class Meta:
        model = InvoiceLine
        fields = ["id", "kind", "description", "amount", "reason", "approved_at", "counts"]


class InvoiceSerializer(serializers.ModelSerializer):
    student = serializers.SerializerMethodField()
    payer = serializers.SerializerMethodField()
    term_name = serializers.CharField(source="term.__str__", read_only=True)
    lines = LineSerializer(many=True, read_only=True)
    total = serializers.SerializerMethodField()
    paid = serializers.SerializerMethodField()
    balance = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = ["id", "number", "student", "payer", "term", "term_name", "kind", "status", "due_on", "note",
                  "lines", "total", "paid", "balance", "created_at"]

    def get_student(self, obj):
        return {"id": obj.student_id, "name": obj.student.full_name, "admission_number": obj.student.admission_number}

    def get_payer(self, obj):
        return {"id": obj.payer_id, "name": str(obj.payer), "parent_id": obj.payer.parent_id} if obj.payer_id else None

    # Annotated in one query by services.with_balances.
    def get_total(self, obj):
        return obj.charges - obj.discounts

    def get_paid(self, obj):
        return obj.paid_amount

    def get_balance(self, obj):
        return 0 if obj.status == Invoice.Status.CANCELLED else obj.balance_due


class NoCreateOrEdit:
    """Bills and payments only change through the fees rules (actions below)."""

    def update(self, request, *args, **kwargs):
        raise MethodNotAllowed(request.method)

    def destroy(self, request, *args, **kwargs):
        raise MethodNotAllowed(request.method)


class InvoiceViewSet(NoCreateOrEdit, SchoolViewSet):
    queryset = Invoice.objects.select_related("student", "payer", "term__session").prefetch_related("lines")
    serializer_class = InvoiceSerializer
    read_capability = "fees.view"
    write_capability = "fees.manage"
    action_capabilities = {"approve_discount": "fees.approve_discount"}
    audit_area = MONEY

    def create(self, request, *args, **kwargs):
        raise MethodNotAllowed("POST", detail="Bills are made with bill-term.")

    def get_queryset(self):
        qs = services.with_balances(super().get_queryset())
        p = self.request.query_params
        for field in ("term", "student", "payer"):
            if p.get(field, "").isdigit():
                qs = qs.filter(**{field: p[field]})
        if p.get("status") in Invoice.Status.values:
            qs = qs.filter(status=p["status"])
        if p.get("owing") == "true":
            qs = qs.filter(status=Invoice.Status.ISSUED, balance_due__gt=0)
        return qs

    def fresh(self, invoice):
        obj = self.get_queryset().get(pk=invoice.pk)
        return Response(InvoiceSerializer(obj, context=self.get_serializer_context()).data)

    @action(detail=True, methods=["post"])
    def cancel(self, request, pk=None):
        invoice = self.get_object()
        services.cancel_invoice(request, invoice, str(request.data.get("reason", "")))
        return self.fresh(invoice)

    @action(detail=True, methods=["post"])
    def discount(self, request, pk=None):
        """Ask for a discount: {"percent": 10, "fee_item": 3, "reason": "..."}
        or {"amount": 2000000, "reason": "..."}. Counts once approved."""
        invoice = self.get_object()
        item = None
        if request.data.get("fee_item") not in (None, ""):
            item = get_object_or_404(FeeItem, pk=request.data["fee_item"], school=request.school)
        try:
            amount = int(request.data["amount"]) if request.data.get("amount") not in (None, "") else None
            percent = float(request.data["percent"]) if request.data.get("percent") not in (None, "") else None
        except (TypeError, ValueError):
            raise ValidationError("The amount or percentage isn't a number.")
        services.request_discount(request, invoice, reason=str(request.data.get("reason", "")),
                                  amount=amount, percent=percent, of_item=item)
        return self.fresh(invoice)

    @action(detail=True, methods=["post"], url_path="approve-discount")
    def approve_discount(self, request, pk=None):
        """{"line": <discount line id>}"""
        invoice = self.get_object()
        line = get_object_or_404(InvoiceLine, pk=request.data.get("line"), invoice=invoice)
        services.approve_discount(request, line)
        return self.fresh(invoice)


class PaymentSerializer(serializers.ModelSerializer):
    payer_name = serializers.CharField(source="payer.__str__", read_only=True)
    family = serializers.SerializerMethodField()
    method_name = serializers.CharField(source="get_method_display", read_only=True)
    recorded_by_name = serializers.SerializerMethodField()
    allocations = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = ["id", "receipt_number", "payer", "payer_name", "family", "amount", "method", "method_name",
                  "reference", "paid_at", "note", "recorded_by_name", "status", "reversed_at", "reversal_reason",
                  "allocations"]

    def get_family(self, obj):
        return services.family_name(obj.payer)

    def get_recorded_by_name(self, obj):
        return (obj.recorded_by.get_full_name() or obj.recorded_by.email) if obj.recorded_by_id else None

    def get_allocations(self, obj):
        return [{"invoice": a.invoice.number, "student": a.invoice.student.full_name, "amount": a.amount}
                for a in obj.allocations.all()]


class RecordPaymentSerializer(serializers.Serializer):
    payer = SchoolField(queryset=Guardian.objects.all())
    amount = serializers.IntegerField(min_value=1, help_text="In kobo.")
    method = serializers.ChoiceField(choices=[m for m in Payment.Method.choices if m[0] != Payment.Method.PAYSTACK])
    reference = serializers.CharField(required=False, allow_blank=True, max_length=100, default="")
    paid_at = serializers.DateTimeField(required=False)
    note = serializers.CharField(required=False, allow_blank=True, max_length=255, default="")
    invoices = SchoolField(queryset=Invoice.objects.all(), many=True, required=False,
                           help_text="Only these bills; otherwise the oldest first.")


class PaymentViewSet(NoCreateOrEdit, SchoolViewSet):
    queryset = Payment.objects.select_related("payer", "recorded_by").prefetch_related("allocations__invoice__student")
    serializer_class = PaymentSerializer
    read_capability = "fees.view"
    write_capability = "fees.manage"
    action_capabilities = {"create": "fees.record_payment"}
    audit_area = MONEY

    def get_queryset(self):
        qs = super().get_queryset()
        p = self.request.query_params
        if p.get("payer", "").isdigit():
            qs = qs.filter(payer=p["payer"])
        if p.get("status") in Payment.Status.values:
            qs = qs.filter(status=p["status"])
        if p.get("method") in Payment.Method.values:
            qs = qs.filter(method=p["method"])
        return qs

    def create(self, request, *args, **kwargs):
        """Record money received by hand (transfer, POS, cash, cheque).
        Paystack payments arrive by themselves."""
        data = RecordPaymentSerializer(data=request.data, context=self.get_serializer_context())
        data.is_valid(raise_exception=True)
        v = data.validated_data
        payment, created = services.record_payment(
            request, v["payer"], v["amount"], v["method"], reference=v["reference"], paid_at=v.get("paid_at"),
            note=v["note"], invoices=v.get("invoices"))
        body = PaymentSerializer(self.get_queryset().get(pk=payment.pk), context=self.get_serializer_context()).data
        body["family_owes"] = services.family_owing(payment.payer)
        body["family_credit"] = services.family_credit(payment.payer)
        body["already_recorded"] = not created
        return Response(body, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    @action(detail=True, methods=["post"])
    def reverse(self, request, pk=None):
        payment = self.get_object()
        services.reverse_payment(request, payment, str(request.data.get("reason", "")))
        return Response(PaymentSerializer(self.get_queryset().get(pk=payment.pk), context=self.get_serializer_context()).data)


def _term_from(request):
    term_id = request.query_params.get("term") or request.data.get("term")
    if term_id not in (None, ""):
        return get_object_or_404(Term, pk=term_id, school=request.school)
    return current_term(request.school)


@api_view(["POST"])
@permission_classes([school_permission("fees.manage")])
def bill_term(request):
    """{"term": <id>, "class_arms": [<id>, ...] (optional)} bills every
    active student once; running it again only bills new students."""
    term = _term_from(request)
    if term is None:
        return Response({"detail": "Set the current term first.", "code": "no_term"}, status=400)
    arms = None
    if request.data.get("class_arms"):
        arms = list(ClassArm.objects.filter(school=request.school, pk__in=request.data["class_arms"]))
    return Response(services.bill_term(request, term, arms))


@api_view(["GET"])
@permission_classes([school_permission("fees.view")])
def debtors(request):
    """The Fees page's debtors list for a term (the current one by default)."""
    term = _term_from(request)
    rows = services.debtors(request.school, term)
    return Response({
        "term": {"id": term.pk, "name": str(term), "due_on": term.fees_due_on} if term else None,
        "families_owing": len(rows),
        "total_owing": sum(r["owing"] for r in rows),
        "debtors": rows,
    })


@api_view(["GET"])
@permission_classes([school_permission("fees.view")])
def family(request, guardian_id: int):
    """One family's account: what they owe, their credit, bills and payments."""
    guardian = get_object_or_404(Guardian, pk=guardian_id, school=request.school)
    bills = services.with_balances(Invoice.objects.filter(payer=guardian)).select_related("student", "payer", "term__session") \
        .prefetch_related("lines").order_by("-created_at")
    payments = Payment.objects.filter(payer=guardian).select_related("payer", "recorded_by") \
        .prefetch_related("allocations__invoice__student")
    ctx = {"request": request}
    return Response({
        "family": services.family_name(guardian),
        "parent_id": guardian.parent_id,
        "phone": guardian.phone,
        "owes": services.family_owing(guardian),
        "credit": services.family_credit(guardian),
        "invoices": InvoiceSerializer(bills, many=True, context=ctx).data,
        "payments": PaymentSerializer(payments, many=True, context=ctx).data,
    })


class FeeItemViewSet(SchoolViewSet):
    queryset = FeeItem.objects.all()
    serializer_class = FeeItemSerializer
    read_capability = "fees.view"
    write_capability = "fees.manage"
    audit_area = MONEY

    def label(self, obj):
        return f"fee item {obj.name}"


class FeeRateViewSet(SchoolViewSet):
    queryset = FeeRate.objects.select_related("fee_item", "level", "class_arm__level")
    serializer_class = FeeRateSerializer
    read_capability = "fees.view"
    write_capability = "fees.manage"
    audit_area = MONEY

    def label(self, obj):
        return f"price of {obj.fee_item} for {obj.scope}"

    def get_queryset(self):
        qs = super().get_queryset()
        term = self.request.query_params.get("term", "")
        return qs.filter(term=term) if term.isdigit() else qs
