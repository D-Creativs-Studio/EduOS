"""Schools made before approval chains get the starter chain, and their
results use it (new schools get the same when they are made)."""

from django.db import migrations

STEPS = [{"role": "hod", "label": "Head of department", "own_department": True},
         {"role": "principal", "label": "Principal", "own_department": False}]


def forwards(apps, schema_editor):
    School = apps.get_model("schools", "School")
    SchoolConfig = apps.get_model("schools", "SchoolConfig")
    ApprovalChain = apps.get_model("approvals", "ApprovalChain")
    for school in School.objects.all():
        chain, _ = ApprovalChain.objects.get_or_create(school=school, name="Result approval",
                                                       defaults={"kind": "results", "steps": STEPS})
        config, _ = SchoolConfig.objects.get_or_create(school=school)
        if config.results_chain_id is None:
            config.results_chain = chain
            config.save(update_fields=["results_chain"])


class Migration(migrations.Migration):
    dependencies = [
        ("approvals", "0001_initial"),
        ("schools", "0005_roles_and_results_settings"),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
