from django.urls import include, path
from rest_framework.routers import SimpleRouter

from academics import api as academics
from approvals import api as approvals
from attendance import api as attendance
from audit.views import audit_list
from fees import api as fees
from fees import online_api
from people import api as people
from people.views import staff_access
from plans.views import my_plan
from results import api as results
from schools.roles_api import role_detail, role_list
from schools.views import health, school_detail, school_public

router = SimpleRouter(trailing_slash=False)
router.register("sessions", academics.SessionViewSet)
router.register("terms", academics.TermViewSet)
router.register("levels", academics.LevelViewSet)
router.register("class-arms", academics.ClassArmViewSet)
router.register("subjects", academics.SubjectViewSet)
router.register("class-subjects", academics.ClassSubjectViewSet)
router.register("staff", people.StaffViewSet)
router.register("students", people.StudentViewSet)
router.register("guardians", people.GuardianViewSet)
router.register("guardian-links", people.GuardianLinkViewSet)
router.register("enrolments", people.EnrolmentViewSet)
router.register("fees/items", fees.FeeItemViewSet)
router.register("fees/rates", fees.FeeRateViewSet)
router.register("fees/invoices", fees.InvoiceViewSet)
router.register("results/components", results.ComponentViewSet)
router.register("results/grades", results.BandViewSet)
router.register("fees/payments", fees.PaymentViewSet)

urlpatterns = [
    # The load balancer checks this to know a server is fit to take traffic.
    path("health", health),
    path("auth/", include("accounts.urls")),
    path("school/public", school_public),
    path("school", school_detail),
    path("staff/<str:staff_id>/access", staff_access),
    path("roles", role_list),
    path("roles/<slug:key>", role_detail),
    path("audit", audit_list),
    path("plan", my_plan),
    path("fees/bill-term", fees.bill_term),
    path("fees/debtors", fees.debtors),
    path("fees/families/<int:guardian_id>", fees.family),
    path("fees/invoices/<int:invoice_id>/pay-online", online_api.pay_online),
    path("paystack/webhook", online_api.webhook),
    path("paystack/payments/<str:reference>", online_api.payment_status),
    path("attendance", attendance.overview),
    path("attendance/registers/<int:arm_id>/<str:on>", attendance.register),
    path("attendance/students/<int:student_id>", attendance.student),
    path("results/template", results.template),
    path("results/sheets", results.sheets),
    path("results/sheets/<int:class_subject_id>", results.sheet),
    path("results/sheets/<int:class_subject_id>/submit", results.submit_sheet),
    path("results/sheets/<int:class_subject_id>/reopen", results.reopen_sheet),
    path("results/publish", results.publish),
    path("results/settings", results.results_settings),
    path("results/holds", results.holds),
    path("results/unlocks", results.unlock),
    path("results/mine", results.my_results),
    path("results/mine/<int:student_id>", results.my_report_card),
    path("approvals", approvals.inbox),
    path("approvals/chains", approvals.chains),
    path("approvals/chains/<int:chain_id>", approvals.chain),
    path("approvals/<int:approval_id>", approvals.detail),
    path("approvals/<int:approval_id>/decide", approvals.decide),
    path("results/broadsheet", results.broadsheet),
    path("results/report-cards", results.report_cards),
    path("results/report-cards/<int:student_id>/comments", results.report_extra),
    path("", include(router.urls)),
]
