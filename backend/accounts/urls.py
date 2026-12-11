from django.urls import path

from . import views

urlpatterns = [
    path("csrf", views.CsrfView.as_view()),
    path("sign-in", views.SignInView.as_view()),
    path("two-step", views.TwoStepView.as_view()),
    path("sign-out", views.SignOutView.as_view()),
    path("me", views.MeView.as_view()),
    path("password", views.ChangePasswordView.as_view()),
    path("password-reset", views.PasswordResetView.as_view()),
    path("password-reset/confirm", views.PasswordResetConfirmView.as_view()),
    path("two-step/setup", views.TwoStepSetupView.as_view()),
    path("two-step/confirm", views.TwoStepConfirmView.as_view()),
]
