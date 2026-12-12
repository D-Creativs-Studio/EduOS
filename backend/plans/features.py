"""
Features a subscription package can include. Everything not listed here
(students, staff, classes, attendance, results, fees recorded by hand,
sign-in, the school page) comes with every package.

To put a new feature behind a package: add it to FEATURES, then either map
the capabilities it unlocks in CAPABILITY_FEATURES, or check it in code with
plans.access.has_feature(school, "key").
"""

FEATURES: dict[str, str] = {
    "messages": "SMS and WhatsApp messages to parents",
    "workflows": "Automatic workflows (fee reminders, absence alerts, ...)",
    "approvals": "Approval chains",
    "online_payments": "Parents pay online with Paystack",
    "audit_log": "The audit log screen",
    "debtors_export": "Debtors list to PDF and Excel",
    "parent_portal": "Parents sign in to see fees and results",
    "ai_assistant": "The AI admin assistant",
    "boardos": "BoardOS smartboard",
}

# A capability only works if the school's package has this feature.
CAPABILITY_FEATURES: dict[str, str] = {
    "messages.send": "messages",
    "workflows.manage": "workflows",
    "approvals.view_all": "approvals",
    "approvals.setup": "approvals",
    "results.own": "parent_portal",
    "audit.view": "audit_log",
    "fees.online_link": "online_payments",
}
