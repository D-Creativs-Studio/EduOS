import { CreditCard, Download, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Bar, Card, CardHeader, CardRow, Pill } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { VerificationGate } from '@/components/app/verification-lock'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  BILLING,
  DEFAULT_BANDS,
  DEFAULT_SPLIT,
  INVOICES,
  type GradeBand,
  type ScorePart,
} from './data'

const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`

const numberInput =
  'h-10 w-full rounded-lg border border-line-strong bg-surface px-2.5 text-[0.9375rem] tabular-nums focus:border-brand-btn focus:outline-none focus:ring-4 focus:ring-brand-btn/15'

/* ---------- Grading and scores ---------- */

export function GradingTab() {
  const notify = useNotify()
  const [saved, setSaved] = useState({ split: DEFAULT_SPLIT, bands: DEFAULT_BANDS, pass: 40 })
  const [split, setSplit] = useState<ScorePart[]>(saved.split)
  const [bands, setBands] = useState<GradeBand[]>(saved.bands)
  const [pass, setPass] = useState(saved.pass)
  const [sample, setSample] = useState(68)

  const total = split.reduce((n, p) => n + (p.max || 0), 0)
  const sorted = [...bands].sort((a, b) => b.min - a.min)
  const bandIssue = bandProblem(sorted)
  const ok = total === 100 && !bandIssue && split.every((p) => p.name.trim())
  const dirty = JSON.stringify({ split, bands, pass }) !== JSON.stringify(saved)
  const grade = sorted.find((b) => sample >= b.min)

  function setPart(i: number, patch: Partial<ScorePart>) {
    setSplit((cur) => cur.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  }
  function setBand(i: number, patch: Partial<GradeBand>) {
    setBands((cur) => cur.map((b, j) => (j === i ? { ...b, ...patch } : b)))
  }

  return (
    <div className="grid items-start gap-5 phone:gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card className="gap-5 phone:gap-4">
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-[0.9375rem] font-semibold">Score split</legend>
          <p className="-mt-1 text-[0.8125rem] text-muted">
            How the 100 marks for each subject are shared out.
          </p>
          {split.map((p, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_5.5rem_2.5rem] items-center gap-2">
              <input
                aria-label={`Part ${i + 1} name`}
                value={p.name}
                onChange={(e) => setPart(i, { name: e.target.value })}
                className={numberInput}
              />
              <input
                aria-label={`${p.name || `Part ${i + 1}`} marks`}
                type="number"
                inputMode="numeric"
                min={0}
                max={100}
                value={p.max}
                onChange={(e) => setPart(i, { max: clamp(e.target.valueAsNumber) })}
                className={numberInput}
              />
              <button
                type="button"
                disabled={split.length <= 2}
                onClick={() => setSplit((cur) => cur.filter((_, j) => j !== i))}
                aria-label={`Remove ${p.name || `part ${i + 1}`}`}
                className="grid size-10 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink disabled:opacity-30"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={split.length >= 5}
              onClick={() => setSplit((cur) => [...cur, { name: `CA ${cur.length}`, max: 0 }])}
              className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand-btn hover:text-brand-deep disabled:opacity-40"
            >
              <Plus className="size-4" aria-hidden="true" />
              Add a test
            </button>
            <p
              role="status"
              className={cn('text-[0.8125rem] font-semibold tabular-nums', total === 100 ? 'text-brand-btn' : 'text-owe')}
            >
              {total === 100 ? '✓ Adds up to 100' : `Adds up to ${total}. It must be 100.`}
            </p>
          </div>
        </fieldset>

        <label className="flex items-center justify-between gap-3 border-t border-line-soft pt-4">
          <span>
            <span className="block text-[0.9375rem] font-semibold">Pass mark</span>
            <span className="block text-[0.8125rem] text-muted">Below this a subject shows as failed.</span>
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            value={pass}
            onChange={(e) => setPass(clamp(e.target.valueAsNumber))}
            className={cn(numberInput, 'w-[5.5rem]')}
          />
        </label>

        <div className="flex justify-end gap-2.5 border-t border-line-soft pt-3.5">
          <Button
            variant="secondary"
            disabled={!dirty}
            onClick={() => {
              setSplit(saved.split)
              setBands(saved.bands)
              setPass(saved.pass)
            }}
          >
            Discard
          </Button>
          <Button
            disabled={!dirty || !ok}
            onClick={() => {
              setSaved({ split, bands: sorted, pass })
              setBands(sorted)
              notify('Grading saved', 'New scores and report cards use it from now on.')
            }}
          >
            Save grading
          </Button>
        </div>
      </Card>

      <Card className="gap-3">
        <CardHeader className="mb-0" title="Grade bands" />
        <div className="grid grid-cols-[4rem_5.5rem_minmax(0,1fr)] gap-x-3 text-xs font-bold uppercase tracking-wide text-muted">
          <span>Grade</span>
          <span>From</span>
          <span>Remark</span>
        </div>
        <div className="flex flex-col">
          {bands.map((b, i) => {
            const fail = b.min < pass
            return (
              <div
                key={i}
                className="grid grid-cols-[4rem_5.5rem_minmax(0,1fr)] items-center gap-x-3 border-t border-line-soft py-1.5"
              >
                <span className={cn('font-display text-lg', fail ? 'text-owe' : 'text-ink')}>
                  {b.grade}
                </span>
                <input
                  aria-label={`${b.grade} starts at`}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  value={b.min}
                  onChange={(e) => setBand(i, { min: clamp(e.target.valueAsNumber) })}
                  className={cn(numberInput, 'h-9')}
                />
                <input
                  aria-label={`${b.grade} remark`}
                  value={b.remark}
                  onChange={(e) => setBand(i, { remark: e.target.value })}
                  className={cn(numberInput, 'h-9 min-w-0')}
                />
              </div>
            )
          })}
        </div>
        {bandIssue ? <p className="text-[0.8125rem] font-semibold text-owe">{bandIssue}</p> : null}

        <div className="mt-1 flex flex-wrap items-center gap-3 rounded-xl bg-head px-4 py-3">
          <label className="flex items-center gap-2 text-sm font-semibold text-ink-soft">
            Try a score
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={sample}
              onChange={(e) => setSample(clamp(e.target.valueAsNumber))}
              className={cn(numberInput, 'h-9 w-20')}
            />
          </label>
          <p className="text-[0.9375rem]" aria-live="polite">
            <strong className="font-display text-lg">{grade?.grade ?? '—'}</strong>{' '}
            <span className="text-ink-soft">{grade?.remark}</span>{' '}
            <Pill tone={sample >= pass ? 'green' : 'red'} className="ml-1">
              {sample >= pass ? 'Pass' : 'Fail'}
            </Pill>
          </p>
        </div>
      </Card>
    </div>
  )
}

function clamp(n: number) {
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0
}

function bandProblem(sorted: GradeBand[]) {
  if (sorted.at(-1)?.min !== 0) return 'The lowest grade must start at 0.'
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].min === sorted[i - 1].min) {
      return `${sorted[i - 1].grade} and ${sorted[i].grade} start at the same score.`
    }
  }
  return null
}

/* ---------- Plan and billing ---------- */

export function BillingTab() {
  const notify = useNotify()
  const termTotal = BILLING.students * BILLING.perStudent

  return (
    <div className="grid items-start gap-5 phone:gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="flex min-w-0 flex-col gap-5 phone:gap-4">
        <Card className="gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Your plan</p>
              <p className="mt-1 font-display text-[1.7rem] leading-tight">{BILLING.plan}</p>
              <p className="text-sm text-ink-soft">
                {naira(BILLING.perStudent)} per student, per term
              </p>
            </div>
            <Pill tone="brand">Active</Pill>
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-sm">
              <span className="font-semibold">Students</span>
              <span className="tabular-nums text-ink-soft">
                {BILLING.students} of {BILLING.studentLimit}
              </span>
            </div>
            <Bar value={(BILLING.students / BILLING.studentLimit) * 100} label="Students used" />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-sm">
              <span className="font-semibold">SMS credits</span>
              <span className="tabular-nums text-ink-soft">
                {BILLING.smsLeft.toLocaleString()} left of {BILLING.smsTotal.toLocaleString()}
              </span>
            </div>
            <Bar value={(BILLING.smsLeft / BILLING.smsTotal) * 100} label="SMS credits left" />
          </div>
          <div className="flex flex-wrap gap-2.5 border-t border-line-soft pt-4">
            <Button variant="secondary" onClick={() => notify('Plans', 'Our team will call you to talk through options.')}>
              Change plan
            </Button>
            <VerificationGate label="Buy SMS credits">
              <Button variant="secondary" onClick={() => notify('SMS top-up requested', 'We’ll send an invoice for 2,000 credits.')}>
                Buy SMS credits
              </Button>
            </VerificationGate>
          </div>
        </Card>

        <Card className="gap-3">
          <CardHeader className="mb-0" title="Payment method" />
          <div className="flex items-center gap-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-head text-ink-soft">
              <CreditCard className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{BILLING.card}</p>
              <p className="text-[0.8125rem] text-muted">Charged automatically at the start of each term</p>
            </div>
            <button
              type="button"
              onClick={() => notify('Card update', 'A secure link was sent to your email.')}
              className="text-sm font-semibold text-brand-btn underline-offset-4 hover:text-brand-deep hover:underline"
            >
              Change
            </button>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="Invoices"
          action={
            <span className="text-sm text-ink-soft">
              Next: <strong className="text-ink">{naira(termTotal)}</strong> on {BILLING.nextDate}
            </span>
          }
        />
        {INVOICES.map((inv) => (
          <CardRow key={inv.id} className="py-2.5">
            <div className="min-w-0">
              <p className="truncate text-[0.9375rem] font-semibold">{inv.term}</p>
              <p className="text-[0.8125rem] text-muted">
                {inv.id} · {inv.students} students
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <span className="text-[0.9375rem] font-semibold tabular-nums">{naira(inv.amount)}</span>
              <Pill tone={inv.status === 'Paid' ? 'green' : 'amber'}>{inv.status}</Pill>
              <button
                type="button"
                onClick={() => notify('Downloading invoice', inv.id)}
                aria-label={`Download invoice ${inv.id}`}
                className="grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
              >
                <Download className="size-4" aria-hidden="true" />
              </button>
            </div>
          </CardRow>
        ))}
      </Card>
    </div>
  )
}
