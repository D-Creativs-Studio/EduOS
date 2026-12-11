from django.contrib import admin

from .models import GradeBand, ReportExtra, ReportTemplate, Score, ScoreComponent, ScoreSheet


@admin.register(ScoreComponent)
class ComponentAdmin(admin.ModelAdmin):
    list_display = ("name", "max_score", "order", "school")
    list_filter = ("school",)


@admin.register(GradeBand)
class BandAdmin(admin.ModelAdmin):
    list_display = ("grade", "min_score", "remark", "school")
    list_filter = ("school",)


@admin.register(ScoreSheet)
class SheetAdmin(admin.ModelAdmin):
    list_display = ("class_subject", "term", "status", "submitted_at", "school")
    list_filter = ("school", "status", "term")


@admin.register(Score)
class ScoreAdmin(admin.ModelAdmin):
    list_display = ("student", "component", "value", "sheet")
    list_filter = ("school",)


admin.site.register(ReportExtra)
admin.site.register(ReportTemplate)
