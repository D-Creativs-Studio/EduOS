"""
A small Paystack client (https://paystack.com/docs/api/), using Python's own
libraries. The secret key comes from PAYSTACK_SECRET_KEY on the server and
never reaches the browser.
"""

import hashlib
import hmac
import json
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings


class PaystackError(Exception):
    pass


def configured() -> bool:
    return bool(settings.PAYSTACK_SECRET_KEY)


def _call(method: str, path: str, body: dict | None = None, query: dict | None = None) -> dict:
    if not configured():
        raise PaystackError("Paystack isn't set up on this server (PAYSTACK_SECRET_KEY).")
    url = settings.PAYSTACK_BASE_URL.rstrip("/") + path
    if query:
        url += "?" + urllib.parse.urlencode(query)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": f"Bearer {settings.PAYSTACK_SECRET_KEY}",
        "Content-Type": "application/json",
        "User-Agent": "EduOS",
    })
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            payload = json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        try:
            message = json.loads(exc.read().decode()).get("message", "")
        except Exception:
            message = ""
        raise PaystackError(message or f"Paystack answered {exc.code}.") from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise PaystackError("Couldn't reach Paystack. Please try again.") from exc
    if not payload.get("status"):
        raise PaystackError(payload.get("message") or "Paystack refused the request.")
    return payload.get("data") or {}


def initialize(*, email: str, amount: int, reference: str, callback_url: str, metadata: dict,
               subaccount: str, bearer: str) -> dict:
    """Start a payment. Returns authorization_url (the page the parent pays
    on), access_code and reference."""
    return _call("POST", "/transaction/initialize", {
        "email": email, "amount": amount, "currency": "NGN", "reference": reference,
        "callback_url": callback_url, "metadata": metadata, "subaccount": subaccount, "bearer": bearer,
    })


def verify(reference: str) -> dict:
    return _call("GET", f"/transaction/verify/{urllib.parse.quote(reference, safe='')}")


def successful_transactions(since_iso: str, until_iso: str) -> list[dict]:
    """Every successful transaction in a window, all pages."""
    out, page = [], 1
    while True:
        batch = _call("GET", "/transaction", query={"status": "success", "from": since_iso, "to": until_iso,
                                                   "perPage": 100, "page": page})
        if not batch:
            return out
        out.extend(batch)
        if len(batch) < 100:
            return out
        page += 1


def signature_valid(raw_body: bytes, signature: str) -> bool:
    """Paystack signs each webhook with HMAC-SHA512 of the raw body, keyed
    with the secret key (header x-paystack-signature)."""
    if not configured() or not signature:
        return False
    expected = hmac.new(settings.PAYSTACK_SECRET_KEY.encode(), raw_body, hashlib.sha512).hexdigest()
    return hmac.compare_digest(expected, signature.strip().lower())
