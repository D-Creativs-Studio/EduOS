from django.core.management.base import BaseCommand

from fees import online


class Command(BaseCommand):
    help = "Record any successful Paystack payment whose webhook didn't arrive."

    def add_arguments(self, parser):
        parser.add_argument("--hours", type=int, default=48, help="How far back to look (default 48).")

    def handle(self, *args, hours, **options):
        result = online.reconcile(hours)
        self.stdout.write(f"Checked {result['checked']} Paystack payments, recorded {result['settled']} missing, "
                          f"marked {result['marked_not_completed']} unfinished links as not completed.")
        if result["not_ours"]:
            self.stdout.write(self.style.WARNING(f"Not from EduOS links: {', '.join(result['not_ours'])}"))
