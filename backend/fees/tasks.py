from celery import shared_task

from . import online


@shared_task
def paystack_reconcile():
    return online.reconcile()
