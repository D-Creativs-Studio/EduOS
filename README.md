# EduOS

The no-code operating system for Nigerian private schools.

| Folder                   | What it is                                                     |
| ------------------------ | -------------------------------------------------------------- |
| [`frontend/`](frontend/) | The web app and BoardOS (React, Vite, Tailwind). Deployed on Vercel. |
| [`backend/`](backend/)   | The API (Django, Django REST Framework, PostgreSQL, Celery, Redis). |

## Run everything in Docker (recommended)

One command starts the backend, PostgreSQL, Redis, a Celery worker, Celery
Beat and the frontend, the same software the live servers use:

```powershell
.\dev up       # start (the first time downloads about 1 GB)
.\dev seed     # add the sample school, Academia Elite School
.\dev admin    # create your admin account
.\dev stop     # stop; everything is kept for next time
.\dev clean    # stop and give the disk space back to Windows (keeps the database)
.\dev clean -DeleteData   # the same, and delete the local database
```

Also `.\dev status`, `.\dev logs backend`, `.\dev test` (tests on PostgreSQL)
and `.\dev manage <django command>`. Frontend: http://localhost:5173,
backend: http://localhost:8000/api/health, admin: http://localhost:8000/admin/.

Docker on Windows keeps everything in one disk file that never shrinks by
itself; `.\dev clean` removes EduOS's images and Docker's build cache, then
compacts that file (Windows asks for administrator permission for that step).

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
`two-step/confirm`. Every capability, and what the built-in roles get by
default, is in `backend/schools/capabilities.py`; each school can change
its roles from there (see below). Views name a capability with
`school_permission("fees.view")`, never a role. Senior roles (proprietor,
automation admin, bursar, principal), and any role that can touch money or
settings, must use two-step verification before they see any school data. Changes worth tracing call `audit.log.record(...)`.

### The API

Everything is under `/api/`. The school comes from the address
(`academia.eduos.com`) or the `X-School` header. Amounts are in kobo.

| Area | Endpoints |
| ---- | --------- |
| School | `school`, `school/public`, `plan`, `audit` |
| Year and classes | `sessions`, `terms` (+ `make-current`), `levels`, `class-arms`, `subjects`, `class-subjects` |
| People | `staff` (+ `staff/<staff id>/access`), `students`, `guardians`, `guardian-links` (+ `consent`), `enrolments` |
| Fees | `fees/items`, `fees/rates`, `fees/bill-term`, `fees/invoices` (+ `cancel`, `discount`, `approve-discount`), `fees/payments` (+ `reverse`), `fees/debtors`, `fees/families/<id>` |

### Paystack

Schools are subaccounts of EduOS's Paystack account, so online payments go
straight to each school's bank. Set `PAYSTACK_SECRET_KEY` in `backend/.env`
and the school's subaccount code (`ACCT_...`) in the admin panel.

- `POST fees/invoices/<id>/pay-online` makes a payment link for a parent.
- `POST paystack/webhook` is the URL to give Paystack (Settings → API Keys &
  Webhooks). Only notices signed with the secret key are accepted.
- `GET paystack/payments/<reference>` is for the page parents return to.
- `python manage.py paystack_reconcile` (and every 6 hours through Celery
  Beat) records any payment whose webhook didn't arrive.

A payment is recorded once, whichever of these sees it first.

### Every school runs its own way

EduOS gives each school building blocks, not fixed rules:

- **Roles** (`roles`): the built-in roles can be switched off, renamed or
  given different capabilities, and a school can make its own (an "Exams
  officer", say) from the capabilities listed there. The proprietor role
  can't be switched off or reduced. A role that can touch money or settings
  must use two-step verification. `POST staff/<id>/access {roles: [...]}`
  gives someone the school's roles.
- **Approval chains** (`approvals/chains`): as many as the school likes. Each
  step is a role or a named person, and the school chooses its rules: may
  someone further up act for an earlier step, may the proprietor act on any
  step, may people approve what they sent. A head of department step can be
  limited to the record's own department. Changing a chain reaches only new
  requests.
- **Results** (`results/settings`): which chain scores go through (or none,
  and the principal publishes), whether results publish as soon as they are
  approved, and whether results are held while fees are owed.

### Attendance, results and approvals

- `attendance/registers/<class_arm>/<date>`: the day's register (form and
  subject teachers of the class).
- `results/sheets/<class_subject>`: a subject's score grid. `.../submit`
  sends it into the school's chain; `.../reopen` sends it back to the teacher.
- `approvals?mine=true`: the steps waiting for you. `approvals/<id>/decide`
  takes `approve`, `reject` or `send_back` (the last two need a reason).
  Each step reminds its approvers after the chain's number of days.
- `results/publish` releases a class's approved results to parents;
  `results/broadsheet` and `results/report-cards` (`&file=pdf`) are for staff.
- `results/mine` is what parents and students see: published results only,
  and not while results are on hold. Held results open as soon as the
  balance is paid. `results/holds` lists who is held and holds one by hand;
  `results/unlocks` opens one with a reason.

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
