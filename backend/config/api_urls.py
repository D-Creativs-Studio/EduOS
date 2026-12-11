from django.urls import include, path
from rest_framework.routers import SimpleRouter

from academics import api as academics
from audit.views import audit_list
from fees import api as fees
from fees import online_api
from people import api as people
from people.views import staff_access
from plans.views import my_plan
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
router.register("fees/payments", fees.PaymentViewSet)

urlpatterns = [
    # The load balancer checks this to know a server is fit to take traffic.
    path("health", health),
    path("auth/", include("accounts.urls")),
    path("school/public", school_public),
    path("school", school_detail),
    path("staff/<str:staff_id>/access", staff_access),
    path("audit", audit_list),
    path("plan", my_plan),
    path("fees/bill-term", fees.bill_term),
    path("fees/debtors", fees.debtors),
    path("fees/families/<int:guardian_id>", fees.family),
    path("fees/invoices/<int:invoice_id>/pay-online", online_api.pay_online),
    path("paystack/webhook", online_api.webhook),
    path("paystack/payments/<str:reference>", online_api.payment_status),
    path("", include(router.urls)),
]
