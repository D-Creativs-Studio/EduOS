from django.contrib import admin

from .models import Mark, Register


class MarkInline(admin.TabularInline):
    model = Mark
    extra = 0
    fields = ("student", "status", "note")


@admin.register(Register)
class RegisterAdmin(admin.ModelAdmin):
    list_display = ("class_arm", "date", "is_late", "taken_by", "school")
    list_filter = ("school", "is_late", "date")
    inlines = [MarkInline]
