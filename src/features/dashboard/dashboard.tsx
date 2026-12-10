import { MessageSquare, Plus } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  Bar,
  Card,
  CardHeader,
  CardRow,
  CountBadge,
  PageHeader,
  StatGrid,
  StatTile,
  TextLink,
} from '@/components/app/kit'
import { EditTermDialog } from '@/components/app/edit-term-dialog'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useOnboarding } from '@/features/onboarding/state'
import { useNow } from '@/lib/use-now'
import { usePageTitle } from '@/lib/use-page-title'
import { STARTER_WORKFLOWS } from '@/lib/workflows'
import { cn } from '@/lib/utils'
import {
  ACTIVITY,
  APPROVALS,
  FEES_BY_CLASS,
  KPIS,
  WORKFLOW_STATS,
} from './data'

export function DashboardPage() {
  usePageTitle('Overview')
  const navigate = useNavigate()
  const { state, setWorkflow } = useOnboarding()
  const now = new Date(useNow())

  const firstName = state.account.fullName.trim().split(/\s+/)[0] || 'there'
  const hour = now.getHours()
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const today = now.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const { term } = state
  const termDates = formatRange(term.startDate, term.endDate)
  const termProgress = progressBetween(term.startDate, term.endDate, now)

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        eyebrow={today}
        title={`${greeting}, ${firstName}`}
        actions={
          <>
            <Button
              variant="secondary"
              className="max-sm:min-w-0 max-sm:flex-1 max-sm:px-2"
              onClick={() => navigate('/app/messages?compose=1')}
            >
              <MessageSquare className="size-4 shrink-0 max-[21.25rem]:hidden" aria-hidden="true" />
              Send a message
            </Button>
            <Button
              className="max-sm:min-w-0 max-sm:flex-1 max-sm:px-2"
              onClick={() => navigate('/app/fees?record=1')}
            >
              <Plus className="size-4 shrink-0 max-[21.25rem]:hidden" aria-hidden="true" />
              Record a payment
            </Button>
          </>
        }
      />

      <div data-tour="overview-stats">
      <StatGrid>
        {KPIS.map((k) => (
          <StatTile
            key={k.label}
            label={k.label}
            value={k.value}
            note={k.note}
            noteTone={k.tone}
          />
        ))}
      </StatGrid>
      </div>

      {/* Two independent columns on wide screens, so a tall card on one side
          never leaves a gap on the other. On narrower screens the columns
          dissolve into one list, in reading order. */}
      <div className="grid items-start gap-5 phone:gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)]">
        <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-5">
          <Card className="order-1 gap-4 xl:order-none">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="font-display text-xl text-ink">Fees by class</h2>
              <div className="flex gap-4 text-[0.8125rem] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm bg-brand-btn" />
                  Paid
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm bg-track" />
                  Outstanding
                </span>
              </div>
            </div>
            <ul className="flex flex-col gap-4">
              {FEES_BY_CLASS.map((f) => (
                <li
                  key={f.cls}
                  className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3.5 text-sm sm:grid-cols-[6.875rem_minmax(0,1fr)_9.375rem]"
                >
                  <span className="font-semibold">{f.cls}</span>
                  <Bar
                    value={f.paid}
                    className="h-3"
                    label={`${f.cls}: ${f.paid}% paid`}
                  />
                  <span className="text-right text-ink-soft">
                    <strong className="text-ink">{f.paid}%</strong> · {f.owing}{' '}
                    owing
                  </span>
                </li>
              ))}
            </ul>
            <TextLink to="/app/fees" className="self-start">
              See debtors list
            </TextLink>
          </Card>

          <Card className="order-4 xl:order-none">
            <CardHeader
              title="Workflows"
              action={<TextLink to="/app/workflows">Manage</TextLink>}
            />
            {STARTER_WORKFLOWS.map((w) => {
              const on = Boolean(state.workflows[w.id])
              return (
                <CardRow key={w.id} className="gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold">{w.name}</p>
                    <p className="mt-0.5 text-[0.8125rem] text-ink-soft">
                      <strong className="font-semibold text-ink">When</strong>{' '}
                      {w.trigger.charAt(0).toLowerCase() + w.trigger.slice(1)} ·{' '}
                      <strong className="font-semibold text-ink">Then</strong>{' '}
                      {w.actions.join(', ').toLowerCase()}
                    </p>
                  </div>
                  <span className="hidden whitespace-nowrap text-[0.8125rem] text-muted sm:inline">
                    {on ? WORKFLOW_STATS[w.id] ?? 'On' : 'Off'}
                  </span>
                  <Switch
                    checked={on}
                    onCheckedChange={(value) => setWorkflow(w.id, value)}
                    aria-label={w.name}
                  />
                </CardRow>
              )
            })}
          </Card>
        </div>
        <div className="contents xl:flex xl:min-w-0 xl:flex-col xl:gap-5">
          <Card className="order-2 xl:order-none">
            <CardHeader
              title="Needs your approval"
              action={<CountBadge>{APPROVALS.length}</CountBadge>}
            />
            {APPROVALS.map((a) => (
              <CardRow key={a.title}>
                <div className="min-w-0">
                  <p className="text-[0.9375rem] font-semibold">{a.title}</p>
                  <p className="text-[0.8125rem] text-muted">{a.meta}</p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => navigate('/app/approvals')}
                >
                  Review
                </Button>
              </CardRow>
            ))}
          </Card>

          <section className="order-3 flex flex-col xl:order-none gap-2.5 rounded-2xl bg-brand-deep px-6 phone:px-4 py-5 phone:py-4 text-rail-text">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-rail-muted">
              This term
            </p>
            <p className="font-display text-[1.6rem] text-white">
              {term.term ? `${term.term} term` : 'No term set'}
            </p>
            <p className="text-sm text-[#C5D9CF]">
              {[term.session, termDates].filter(Boolean).join(' · ') ||
                'Add the term dates to track progress'}
            </p>
            <Bar
              value={termProgress}
              className="bg-white/15"
              fill="bg-[#7FC4A2]"
              label="Term progress"
            />
            <EditTermDialog
              trigger={
                <button
                  type="button"
                  className="w-fit text-left text-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                >
                  {termProgress >= 100 ? 'Set up the next term' : 'Edit term dates'}
                </button>
              }
            />
          </section>

          <Card className="order-5 xl:order-none">
            <CardHeader
              title="Recent activity"
              action={<TextLink to="/app/audit">Audit log</TextLink>}
            />
            <ul>
              {ACTIVITY.map((e) => (
                <li
                  key={e.text}
                  className="flex gap-3 border-t border-line-soft py-2.5"
                >
                  <span
                    aria-hidden="true"
                    className={cn('mt-[0.4375rem] size-2 shrink-0 rounded-full', {
                      'bg-brand-btn': e.kind === 'good',
                      'bg-alert': e.kind === 'waiting',
                      'bg-owe': e.kind === 'problem',
                      'bg-muted': e.kind === 'info',
                    })}
                  />
                  <div className="min-w-0">
                    <p className="text-sm leading-snug">{e.text}</p>
                    <p className="mt-0.5 text-xs text-muted">{e.when}</p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  )
}

function formatRange(start: string, end: string) {
  const a = new Date(start)
  const b = new Date(end)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return ''
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return `${fmt(a)} to ${fmt(b)}`
}

function progressBetween(start: string, end: string, now: Date) {
  const a = new Date(start).getTime()
  const b = new Date(end).getTime()
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0
  return Math.round(((now.getTime() - a) / (b - a)) * 100)
}
