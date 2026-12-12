"""
Every capability EduOS has, what each built-in role gets by default, and the
words a school sees when it builds its own roles.

A school can switch built-in roles off, rename them, change what they can do
(all but the proprietor) and make new roles from these capabilities; see
schools/roles.py. Code always asks for a capability, never for a role.
"""

from .models import Role

R = Role
STAFF = {R.PROPRIETOR, R.AUTOMATION_ADMIN, R.BURSAR, R.ADMIN_OFFICER, R.PRINCIPAL, R.HOD, R.TEACHER}
TEACHING = {R.TEACHER, R.HOD}
FAMILY = {R.PARENT, R.STUDENT, R.FORMER_STUDENT}

# Built-in roles' defaults (PRD "Default permissions").
CAPABILITIES: dict[str, set[str]] = {
    "school.view": STAFF,
    "school.manage": {R.PROPRIETOR, R.PRINCIPAL},
    "roles.manage": {R.PROPRIETOR},
    "students.view": STAFF,
    "students.manage": {R.PROPRIETOR, R.PRINCIPAL, R.ADMIN_OFFICER},
    "staff.view": STAFF - TEACHING,  # teachers see colleagues through their classes
    "staff.manage": {R.PROPRIETOR, R.PRINCIPAL, R.ADMIN_OFFICER},
    "classes.manage": {R.PROPRIETOR, R.PRINCIPAL, R.ADMIN_OFFICER},
    "attendance.take": TEACHING,  # their own classes only; checked in the view
    "attendance.view": STAFF - {R.BURSAR, R.AUTOMATION_ADMIN},
    "results.enter": TEACHING,     # their own subjects only
    "results.view": {R.PROPRIETOR, R.PRINCIPAL, R.HOD, R.TEACHER},  # PRD: bursar has no results access
    "results.view_all": {R.PROPRIETOR, R.PRINCIPAL, R.HOD},
    "results.setup": {R.PROPRIETOR, R.PRINCIPAL},  # score split, grades, report card template
    "results.principal_comment": {R.PROPRIETOR, R.PRINCIPAL},
    "results.publish": {R.PROPRIETOR, R.PRINCIPAL},
    "results.lock": {R.PROPRIETOR, R.PRINCIPAL, R.BURSAR},  # PRD: hold or open results over fees
    "results.own": {R.PARENT, R.STUDENT},  # their own children / themselves; checked in the view
    "fees.view": {R.PROPRIETOR, R.BURSAR, R.PRINCIPAL},
    "fees.record_payment": {R.PROPRIETOR, R.BURSAR},
    "fees.manage": {R.PROPRIETOR, R.BURSAR},
    "fees.approve_discount": {R.PROPRIETOR, R.PRINCIPAL},
    "fees.online_link": {R.PROPRIETOR, R.BURSAR},  # Paystack payment links
    "staff.salary": {R.PROPRIETOR, R.BURSAR},  # salary bank details
    "messages.send": {R.PROPRIETOR, R.PRINCIPAL, R.ADMIN_OFFICER, R.AUTOMATION_ADMIN},
    "workflows.manage": {R.PROPRIETOR, R.AUTOMATION_ADMIN},
    "approvals.view_all": {R.PROPRIETOR, R.PRINCIPAL},
    "approvals.setup": {R.PROPRIETOR, R.PRINCIPAL},
    "audit.view": {R.PROPRIETOR, R.PRINCIPAL},
}

# (group, what it lets someone do), for the role builder.
LABELS: dict[str, tuple[str, str]] = {
    "school.view": ("School", "Use the staff side of EduOS"),
    "school.manage": ("School", "Change the school's details and settings"),
    "roles.manage": ("School", "Make and change roles"),
    "students.view": ("People", "See students and parents"),
    "students.manage": ("People", "Add and change students and parents"),
    "staff.view": ("People", "See all staff"),
    "staff.manage": ("People", "Add staff and give them logins"),
    "staff.salary": ("People", "See and change salary bank details"),
    "classes.manage": ("Classes", "Set up classes, subjects and terms"),
    "attendance.take": ("Attendance", "Take the register for their own classes"),
    "attendance.view": ("Attendance", "See attendance"),
    "results.enter": ("Results", "Enter scores for subjects they teach"),
    "results.view": ("Results", "See results for classes they teach"),
    "results.view_all": ("Results", "See every class's results"),
    "results.setup": ("Results", "Set the score split, grades and report card design"),
    "results.principal_comment": ("Results", "Write the principal's comment on report cards"),
    "results.publish": ("Results", "Publish results to parents and send scores back"),
    "results.lock": ("Results", "Hold or open a student's results over fees"),
    "results.own": ("Family", "See their own child's (or their own) results"),
    "fees.view": ("Fees", "See fees, bills and debtors"),
    "fees.record_payment": ("Fees", "Record payments"),
    "fees.manage": ("Fees", "Set fees and make bills"),
    "fees.approve_discount": ("Fees", "Approve discounts"),
    "fees.online_link": ("Fees", "Send online payment links"),
    "messages.send": ("Messages", "Send messages to parents"),
    "workflows.manage": ("Automation", "Build and switch workflows on or off"),
    "approvals.view_all": ("Approvals", "See every approval request (anyone sees the steps given to them)"),
    "approvals.setup": ("Approvals", "Make and change approval chains"),
    "audit.view": ("School", "See the audit log"),
}

# Only for parents and students; a staff role can't have them.
FAMILY_CAPABILITIES = {"results.own"}

# A role with any of these must use two-step verification (PRD NFR-02:
# anyone who can touch money, staff access or the school's set-up).
TWO_STEP_CAPABILITIES = {
    "school.manage", "roles.manage", "staff.salary", "fees.record_payment", "fees.manage",
    "fees.approve_discount", "fees.online_link", "workflows.manage", "approvals.setup",
}

assert set(LABELS) == set(CAPABILITIES), "Every capability needs a label for the role builder."
