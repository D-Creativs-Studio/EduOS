# EduOS

The no-code operating system for Nigerian private schools. This repository is
the EduOS web frontend (run everything below from this `frontend` folder).

## Stack

- **React 19** + **TypeScript** (Vite)
- **Tailwind CSS v4** (via `@tailwindcss/vite`)
- **Radix Primitives** for accessible, unstyled interactive components
- **React Router** for routing
- **lucide-react** for icons
- **clsx** + **tailwind-merge** (`cn` helper in `src/lib/utils.ts`)

## Scripts

```bash
npm run dev      # start the dev server
npm run build    # type-check and build for production
npm run preview  # preview the production build
npm run lint     # run oxlint
```

## Routes

| Path                     | Screen                                              |
| ------------------------ | --------------------------------------------------- |
| `/`                      | Redirects to the dashboard or the first setup step  |
| `/onboarding/account`    | School account, admin details, password, consent    |
| `/onboarding/verify`     | Six-digit email verification (demo accepts any)     |
| `/onboarding/profile`    | Logo, brand colour, school type, location, motto    |
| `/onboarding/session`    | Session and term dates                              |
| `/onboarding/workflows`  | Five starter workflows, all off by default          |
| `/onboarding/ready`      | Setup summary and next steps                        |
| `/signin`                | Sign in with password reset dialog                  |
| `/app`                   | App shell + dashboard overview                      |

## Structure

```
src/
  components/
    brand/      # EduOS logo and school mark
    layout/     # auth split-screen shell and app shell
    ui/         # buttons, fields, select, switch, dialog, badge
  features/
    auth/       # sign in
    dashboard/  # overview screen
    onboarding/ # state, layout, stepper and step screens
  lib/          # cn helper, page titles, workflow data
  App.tsx       # router
  index.css     # Tailwind entry and design tokens
```

## Demo behaviour

This is a frontend preview without a backend.

- Onboarding state lives in `localStorage` under `eduos.demo.v1`. The password
  is never persisted.
- Email verification accepts any six digits, and sign-in accepts any valid email
  and password.
- The dashboard shows honest empty states (zero students, zero fees) because no
  school data is loaded yet.
- Sections outside onboarding and the dashboard are marked **Soon** in the
  sidebar.

Use **Restart onboarding** in the account menu to clear the saved demo state.
