# EduOS

The no-code operating system for Nigerian private schools.

| Folder                   | What it is                                                     |
| ------------------------ | -------------------------------------------------------------- |
| [`frontend/`](frontend/) | The web app and BoardOS (React, Vite, Tailwind). Deployed on Vercel. |
| [`backend/`](backend/)   | The API (Django, Django REST Framework, PostgreSQL, Celery, Redis). |

## Frontend

```bash
cd frontend
npm install
npm run dev
```

On Vercel, the project's **Root Directory** must be `frontend`.

## Backend

Needs Python 3.13 (see `backend/.python-version`).

```bash
cd backend
python -m venv .venv
.venv/Scripts/activate        # Windows; on macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # then fill it in
python manage.py migrate
python manage.py runserver
python manage.py test
```

Every table that belongs to a school extends `schools.models.TenantModel`, and
the current school comes from `request.school` (set by
`schools.middleware.TenantMiddleware`). `GET /api/health` is the load
balancer's health check.

### Sign-in and permissions

All under `/api/auth/`: `csrf`, `sign-in`, `two-step`, `sign-out`, `me`,
`password`, `password-reset`, `password-reset/confirm`, `two-step/setup`,
`two-step/confirm`. What each role may do is one table:
`backend/schools/permissions.py`. Views name a capability with
`school_permission("fees.view")`; senior roles (proprietor, automation
admin, bursar, principal) must use two-step verification before they see
any school data. Changes worth tracing call `audit.log.record(...)`.

### The API

Everything is under `/api/`. The school comes from the address
(`academia.eduos.com`) or the `X-School` header. Amounts are in kobo.

| Area | Endpoints |
| ---- | --------- |
| School | `school`, `school/public`, `plan`, `audit` |
| Year and classes | `sessions`, `terms` (+ `make-current`), `levels`, `class-arms`, `subjects`, `class-subjects` |
| People | `staff` (+ `staff/<staff id>/access`), `students`, `guardians`, `guardian-links` (+ `consent`), `enrolments` |
| Fees | `fees/items`, `fees/rates`, `fees/bill-term`, `fees/invoices` (+ `cancel`, `discount`, `approve-discount`), `fees/payments` (+ `reverse`), `fees/debtors`, `fees/families/<id>` |

### Packages

What each subscription package includes is data, edited in the admin panel
(Plans). Feature keys are in `backend/plans/features.py`; a capability that
needs a feature is refused with `upgrade_required`, adding students past the
limit with `student_limit`, and changes after a package ends with
`subscription_inactive` (reading and exporting still work).

## Branches

Work flows **device → `staging` → `main`**:

- Commit on `staging` (main refuses direct commits).
- `git push origin staging` first builds the frontend and runs the backend tests on your device; the push only goes ahead if they pass. Test on the Vercel preview link.
- Promote to production: `git switch main && git merge staging && git push origin main`. The push is refused for anything not already on `staging`.

After cloning, turn the checks on once: `git config core.hooksPath .githooks`
