from django.contrib import admin

from .models import AcademicSession, ClassArm, ClassSubject, Level, Subject, Term


class TermInline(admin.TabularInline):
    model = Term
    extra = 0
    fields = ("school", "number", "starts_on", "ends_on", "is_current")


@admin.register(AcademicSession)
class AcademicSessionAdmin(admin.ModelAdmin):
    list_display = ("name", "school", "starts_on", "ends_on")
    list_filter = ("school",)
    inlines = [TermInline]


@admin.register(Term)
class TermAdmin(admin.ModelAdmin):
    list_display = ("__str__", "school", "starts_on", "ends_on", "is_current")
    list_filter = ("school", "is_current")


@admin.register(Level)
class LevelAdmin(admin.ModelAdmin):
    list_display = ("name", "school", "order")
    list_filter = ("school",)


@admin.register(ClassArm)
class ClassArmAdmin(admin.ModelAdmin):
    list_display = ("__str__", "school", "form_teacher", "is_active")
    list_filter = ("school", "level")


@admin.register(Subject)
class SubjectAdmin(admin.ModelAdmin):
    list_display = ("name", "code", "school")
    list_filter = ("school",)


@admin.register(ClassSubject)
class ClassSubjectAdmin(admin.ModelAdmin):
    list_display = ("subject", "class_arm", "teacher", "school")
    list_filter = ("school",)
