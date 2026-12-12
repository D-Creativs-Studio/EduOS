from celery import shared_task

from . import services


@shared_task
def send_approval_reminders():
    return services.send_reminders()
