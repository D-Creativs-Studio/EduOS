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
