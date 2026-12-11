import json

from django.core.exceptions import ValidationError
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle

from schools.permissions import school_permission

from . import online, paystack
from .models import Invoice
from .money import naira


@api_view(["POST"])
@permission_classes([school_permission("fees.online_link")])
def pay_online(request, invoice_id: int):
    """A Paystack link for a bill, to send to the parent (WhatsApp, SMS).
    {"amount": <kobo>} to ask for part of it; the balance otherwise."""
    invoice = get_object_or_404(Invoice, pk=invoice_id, school=request.school)
    amount = request.data.get("amount")
    try:
        amount = int(amount) if amount not in (None, "") else None
    except (TypeError, ValueError):
        raise ValidationError("The amount isn't a number.")
    try:
        charge = online.start_payment(request, invoice, amount)
    except online.NotReady as exc:
        return Response({"detail": " ".join(exc.messages), "code": "online_payments_not_ready"}, status=400)
    except paystack.PaystackError as exc:
        return Response({"detail": f"Paystack: {exc}", "code": "paystack_error"}, status=502)
    return Response({
        "reference": charge.reference,
        "link": charge.authorization_url,
        "amount": charge.amount,
        "message": (f"Dear {invoice.payer}, please pay {naira(charge.amount)} for {invoice.student.first_name}'s "
                    f"{invoice.term} fees at {invoice.school.name}: {charge.authorization_url}"),
    }, status=201)


@csrf_exempt
@require_POST
def webhook(request):
    """Paystack calls this when a payment succeeds. Only signed notices are
    accepted. It always answers quickly with 200 so Paystack doesn't keep
    resending; the nightly reconciliation catches anything missed."""
    raw = request.body
    if not paystack.signature_valid(raw, request.headers.get("X-Paystack-Signature", "")):
        return JsonResponse({"ok": False}, status=401)
    try:
        json.loads(raw.decode())
    except (ValueError, UnicodeDecodeError):
        return JsonResponse({"ok": False}, status=400)
    return JsonResponse({"ok": True, "outcome": online.handle_webhook(raw)})


class ReturnPageThrottle(AnonRateThrottle):
    rate = "30/min"


@api_view(["GET"])
@permission_classes([AllowAny])
@throttle_classes([ReturnPageThrottle])
def payment_status(request, reference: str):
    """For the page parents land on after paying. Says only whether it went
    through, with the receipt number; nothing else about the family."""
    try:
        charge = online.check(reference)
    except paystack.PaystackError:
        return Response({"detail": "Couldn't reach Paystack. Please refresh in a minute.", "code": "paystack_error"}, status=502)
    if charge is None:
        return Response({"detail": "Payment not found.", "code": "not_found"}, status=404)
    return Response({
        "status": charge.status,
        "school": charge.school.name,
        "amount": charge.amount,
        "receipt_number": charge.payment.receipt_number if charge.payment_id else None,
    })
