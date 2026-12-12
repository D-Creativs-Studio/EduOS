from django.apps import AppConfig


class PlansConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "plans"

    def ready(self):
        from django.db.models.signals import post_save

        from schools.models import School

        from .models import Subscription

        def new_school_trial(sender, instance, created, raw=False, **kwargs):
            if created and not raw:
                Subscription.start_trial(instance)
                # Every school also starts with its settings, score split and grade scale.
                from approvals.models import set_up_defaults as starter_chains
                from results.models import set_up_defaults
                from schools.models import SchoolConfig

                SchoolConfig.for_school(instance)
                set_up_defaults(instance)
                starter_chains(instance)

        post_save.connect(new_school_trial, sender=School, dispatch_uid="plans.new_school_trial")
