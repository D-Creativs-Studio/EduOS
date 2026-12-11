"""Schools made before results existed get the usual score split, the WAEC
grade scale and their settings."""

import datetime

from django.db import migrations

SPLIT = [("First test (CA 1)", 20), ("Second test (CA 2)", 20), ("Exam", 60)]
BANDS = [("A1", 75, "Excellent"), ("B2", 70, "Very good"), ("B3", 65, "Good"), ("C4", 60, "Credit"),
         ("C5", 55, "Credit"), ("C6", 50, "Credit"), ("D7", 45, "Pass"), ("E8", 40, "Pass"), ("F9", 0, "Fail")]
AFFECTIVE = ["Punctuality", "Neatness", "Politeness", "Attentiveness in class", "Relationship with others"]
PSYCHOMOTOR = ["Handwriting", "Sports and games", "Drawing and painting", "Musical skills"]


def add(apps, schema_editor):
    School = apps.get_model("schools", "School")
    SchoolConfig = apps.get_model("schools", "SchoolConfig")
    ScoreComponent = apps.get_model("results", "ScoreComponent")
    GradeBand = apps.get_model("results", "GradeBand")
    for school in School.objects.all():
        SchoolConfig.objects.get_or_create(school=school, defaults={
            "register_late_after": datetime.time(9, 0), "messages_from": datetime.time(7, 0),
            "messages_until": datetime.time(20, 0), "affective_traits": AFFECTIVE, "psychomotor_traits": PSYCHOMOTOR})
        if not ScoreComponent.objects.filter(school=school).exists():
            for i, (name, top) in enumerate(SPLIT):
                ScoreComponent.objects.create(school=school, name=name, max_score=top, order=i)
        if not GradeBand.objects.filter(school=school).exists():
            for grade, floor, remark in BANDS:
                GradeBand.objects.create(school=school, grade=grade, min_score=floor, remark=remark)


class Migration(migrations.Migration):
    dependencies = [("results", "0001_initial"), ("schools", "0004_schoolconfig")]
    operations = [migrations.RunPython(add, migrations.RunPython.noop)]
