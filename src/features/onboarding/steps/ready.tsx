import { ArrowRight, Check, PartyPopper } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { SchoolMark } from '@/components/brand/school-mark'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { STARTER_WORKFLOWS } from '@/lib/workflows'
import { offerTour } from '@/features/tour/store'
import { useOnboarding } from '../state'

const nextSteps = [
  {
    label: 'Invite your team',
    detail: 'Teachers, bursars, HODs and your principal.',
  },
  {
    label: 'Import students',
    detail: 'Add a class by hand or upload a CSV.',
  },
  {
    label: 'Set up fee items',
    detail: 'Tuition, levies and optional items per class.',
  },
]

export function ReadyStep() {
  const { state, activeWorkflows, complete } = useOnboarding()
  const navigate = useNavigate()

  const firstName = state.account.fullName.trim().split(/\s+/)[0]
  const schoolName = state.account.schoolName.trim() || 'Your school'
  const location = [state.profile.city, state.profile.state]
    .filter(Boolean)
    .join(', ')
  const termLabel = state.term.term
    ? `${state.term.term} term · ${state.term.session}`
    : 'Not set'

  function enterDashboard() {
    complete()
    offerTour()
    navigate('/app')
  }

  return (
    <div>
      <p className="flex items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-primary">
        <span className="grid size-7 place-items-center rounded-lg bg-primary-soft">
          <PartyPopper className="size-3.5" aria-hidden="true" />
        </span>
        School setup complete
      </p>
      <h1 className="mt-3 text-balance font-display text-[1.85rem] leading-[1.08] text-ink sm:text-[2.2rem] short:mt-2">
        {firstName ? `You're set up, ${firstName}.` : "You're all set."}
      </h1>
      <p className="mt-2.5 max-w-lg text-[0.9375rem] leading-relaxed text-ink-soft short:text-sm">
        {schoolName} is ready on EduOS. Here's what we'll start with — you can
        change any of it as you go.
      </p>

      <dl className="mt-6 phone:mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line short:mt-5">
        <div className="col-span-2 flex items-center gap-3 bg-surface px-4 py-3">
          <SchoolMark
            name={schoolName}
            logo={state.profile.logo}
            color={state.profile.color}
          />
          <div className="min-w-0">
            <dt className="sr-only">School</dt>
            <dd className="truncate text-sm font-semibold text-ink">
              {schoolName}
            </dd>
            <dd className="truncate text-xs text-muted">
              {location || 'Location not set'}
            </dd>
          </div>
        </div>
        <div className="col-span-2 flex items-center justify-between gap-3 bg-surface px-4 py-3">
          <dt className="text-[0.6875rem] uppercase tracking-wide text-muted">School ID</dt>
          <dd className="truncate font-mono text-sm font-semibold tracking-wide text-ink">
            {state.schoolId}
          </dd>
        </div>
        <div className="bg-surface px-4 py-3">
          <dt className="text-[0.6875rem] uppercase tracking-wide text-muted">Term</dt>
          <dd className="mt-0.5 truncate text-sm font-semibold text-ink">
            {termLabel}
          </dd>
        </div>
        <div className="bg-surface px-4 py-3">
          <dt className="text-[0.6875rem] uppercase tracking-wide text-muted">
            Workflows
          </dt>
          <dd className="mt-0.5 text-sm font-semibold text-ink">
            {activeWorkflows} of {STARTER_WORKFLOWS.length} on
          </dd>
        </div>
        <div className="col-span-2 flex items-center justify-between gap-3 bg-surface px-4 py-3">
          <dt className="text-[0.6875rem] uppercase tracking-wide text-muted">
            Sign-in email
          </dt>
          <dd className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-ink">
            {state.verified ? (
              <span className="grid size-4 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                <Check className="size-2.5" strokeWidth={3.5} aria-hidden="true" />
              </span>
            ) : null}
            <span className="truncate">{state.account.email || '—'}</span>
          </dd>
        </div>
      </dl>

      <div className="mt-5 short:mt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          Next, when you're ready
        </p>
        <ul className="mt-2 grid gap-2 sm:grid-cols-3">
          {nextSteps.map((step) => (
            <li
              key={step.label}
              className="rounded-xl border border-dashed border-line-strong px-3 py-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[0.8125rem] font-semibold text-ink">{step.label}</p>
                <Badge tone="outline">Soon</Badge>
              </div>
              <p className="mt-1 text-[0.6875rem] leading-snug text-muted">
                {step.detail}
              </p>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-6 phone:mt-4 flex flex-col gap-3 sm:flex-row sm:items-center short:mt-5">
        <Button type="button" size="lg" onClick={enterDashboard}>
          Go to dashboard
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          size="lg"
          variant="ghost"
          onClick={() => navigate('/onboarding/workflows')}
        >
          Review workflows
        </Button>
      </div>
    </div>
  )
}
