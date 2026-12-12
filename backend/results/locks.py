"""
Holding results back while fees are owed (PRD FEE-06, US-03).

Whether a student's results are held is worked out each time someone asks,
from their balance at that moment, so they open as soon as a payment clears
(a Paystack payment lands within seconds of the webhook). Staff always see
results; the hold is on what parents and students see.

In order:
  1. a staff unlock for the term opens results, whatever is owed
  2. a lock by hand or by a workflow holds them (an until_paid lock lifts
     itself once nothing is owed)
  3. the school's fee rule, if turned on, holds them while more than the
     school's minimum is owed
"""

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from audit.log import record
from audit.models import AuditEvent
from fees.models import Invoice
from fees.money import naira
from fees.services import with_balances
from schools.models import SchoolConfig

from .models import ResultLock, ResultUnlock

RESULTS = AuditEvent.Area.RESULTS


def owed(student) -> int:
    rows = with_balances(Invoice.objects.filter(student=student, status=Invoice.Status.ISSUED))
    return sum(max(r.balance_due, 0) for r in rows)


def owed_by_student(school, students) -> dict[int, int]:
    """The same as owed() for many students at once."""
    totals: dict[int, int] = {}
    rows = with_balances(Invoice.objects.filter(school=school, student__in=students, status=Invoice.Status.ISSUED))
    for r in rows:
        totals[r.student_id] = totals.get(r.student_id, 0) + max(r.balance_due, 0)
    return totals


def _active_locks(student, term):
    return ResultLock.objects.filter(student=student, lifted_at__isnull=True).filter(Q(term=term) | Q(term__isnull=True))


def _unlock(student, term):
    return ResultUnlock.objects.filter(student=student, term=term, revoked_at__isnull=True).first()


def hold(student, term, balance: int | None = None, config=None) -> dict | None:
    """None if the family may see this term's results, else why not:
    {"code", "message", "owed", "by"}. by is "fees" or "lock"."""
    if _unlock(student, term) is not None:
        return None
    balance = owed(student) if balance is None else balance
    for lock in _active_locks(student, term):
        if lock.until_paid and balance <= 0:
            ResultLock.objects.filter(pk=lock.pk, lifted_at__isnull=True).update(
                lifted_at=timezone.now(), lift_reason="Fees paid")
            continue
        message = "This term's results are on hold. Please contact the school."
        if lock.until_paid:
            message = (f"This term's results are on hold until the fee balance of {naira(balance)} is paid. "
                       "They open as soon as it is.")
        return {"code": "results_locked", "message": message, "owed": balance, "by": "lock"}
    config = config or SchoolConfig.for_school(student.school)
    if config.lock_results_for_fees and balance > config.lock_results_min_owed:
        return {"code": "results_locked",
                "message": (f"This term's results are on hold until the fee balance of {naira(balance)} is paid. "
                            "They open as soon as it is."),
                "owed": balance, "by": "fees"}
    return None


@transaction.atomic
def lock(request, student, term, reason: str, until_paid: bool = False,
         source: str = ResultLock.Source.STAFF) -> ResultLock:
    """Hold a student's results. term=None holds every term. Cancels any
    unlock for the term, so the newest decision wins."""
    reason = (reason or "").strip()
    if not reason:
        raise ValidationError("Say why the results are being held.")
    unlocks = ResultUnlock.objects.filter(student=student, revoked_at__isnull=True)
    if term is not None:
        unlocks = unlocks.filter(term=term)
    unlocks.update(revoked_at=timezone.now())
    user = getattr(request, "user", None)
    made = ResultLock.objects.create(school=student.school, student=student, term=term, reason=reason[:255],
                                     until_paid=until_paid, source=source,
                                     locked_by=user if user is not None and user.is_authenticated else None)
    record(request, "results.locked", f"Held {student.full_name}'s results"
           + (f" for {term}" if term else "") + f": {reason}", area=RESULTS, school=student.school, target=student)
    return made


@transaction.atomic
def unlock(request, student, term, reason: str) -> ResultUnlock:
    """Open one student's results for a term although fees are owed. A
    reason is required; it goes in the audit log."""
    reason = (reason or "").strip()
    if not reason:
        raise ValidationError("Say why the results are being opened.")
    now = timezone.now()
    _active_locks(student, term).filter(term=term).update(lifted_at=now, lifted_by=request.user, lift_reason=reason[:255])
    ResultUnlock.objects.filter(student=student, term=term, revoked_at__isnull=True).update(revoked_at=now)
    made = ResultUnlock.objects.create(school=student.school, student=student, term=term, reason=reason[:255],
                                       unlocked_by=request.user)
    record(request, "results.unlocked", f"Opened {student.full_name}'s results for {term} by hand: {reason}",
           area=RESULTS, school=student.school, target=student)
    return made
