import {
  ArrowUpRight,
  BadgeCheck,
  CalendarCheck,
  Check,
  Clock,
  GraduationCap,
  MessagesSquare,
  ScrollText,
  Sparkles,
  Wallet,
} from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Reveal, SectionHeading, SpotlightCard } from './primitives'
import { useInView } from './use-in-view'

function CardHead({
  icon,
  title,
  body,
}: {
  icon: ReactNode
  title: string
  body: string
}) {
  return (
    <div>
      <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand-btn">
        {icon}
      </span>
      <h3 className="mt-4 text-lg font-semibold tracking-tight text-ink">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{body}</p>
    </div>
  )
}

/* ---- Small live-looking illustrations inside the cards ---- */

const BARS = [
  { m: 'Sep', v: 38 },
  { m: 'Oct', v: 56 },
  { m: 'Nov', v: 71 },
  { m: 'Dec', v: 78 },
  { m: 'Jan', v: 64 },
  { m: 'Feb', v: 85 },
  { m: 'Mar', v: 92 },
]

function FeesArt() {
  const [ref, shown] = useInView<HTMLDivElement>(0.3)
  return (
    <div ref={ref} data-shown={shown} className="mt-6 rounded-2xl border border-line bg-canvas p-4">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <p className="text-xs text-muted">Collected this term</p>
          <p className="font-display text-3xl text-ink">₦14.2M</p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">
          <ArrowUpRight className="size-3" aria-hidden="true" /> 23% vs last term
        </span>
      </div>
      <div className="mt-4 flex h-28 items-end gap-2">
        {BARS.map((b, i) => (
          <div key={b.m} className="flex flex-1 flex-col items-center gap-1.5">
            <div
              className="lp-bar w-full rounded-t-md bg-gradient-to-t from-brand-btn to-[#3a9b70]"
              style={{ height: `${b.v}%`, '--lp-delay': `${i * 70}ms` } as CSSProperties}
            />
            <span className="text-[0.625rem] text-muted">{b.m}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function ApprovalArt() {
  const steps = [
    { who: 'Mr. Okafor', role: 'Teacher · submitted', done: true },
    { who: 'Mrs. Obi', role: 'HOD · approved', done: true },
    { who: 'You', role: 'Principal · reviewing', done: false },
  ]
  return (
    <ol className="mt-6 space-y-0">
      {steps.map((s, i) => (
        <li key={s.who} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 ? (
            <span
              aria-hidden="true"
              className="absolute left-[0.9375rem] top-8 h-[calc(100%-2rem)] w-px overflow-hidden bg-line"
            >
              <span
                className="lp-travel-y absolute left-0 h-4 w-px bg-brand-btn"
                style={{ '--lp-delay': `${i * 1.2}s` } as CSSProperties}
              />
            </span>
          ) : null}
          <span
            className={cn(
              'relative grid size-8 shrink-0 place-items-center rounded-full border text-xs font-bold',
              s.done
                ? 'border-brand-btn bg-brand-btn text-white'
                : 'border-dashed border-accent bg-accent-soft text-accent',
            )}
          >
            {s.done ? <Check className="size-4" aria-hidden="true" /> : <Clock className="size-4" aria-hidden="true" />}
          </span>
          <span className="pt-1">
            <span className="block text-sm font-semibold text-ink">{s.who}</span>
            <span className="block text-xs text-muted">{s.role}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

const REGISTER = 'PPPAPPPPLPPPPPAPPPPPPPPPLPPPPPPAPPPP'

function AttendanceArt() {
  return (
    <div className="mt-6">
      <div className="grid grid-cols-9 gap-1.5">
        {REGISTER.split('').map((c, i) => (
          <span
            key={i}
            className={cn(
              'aspect-square rounded-md',
              c === 'P' && 'bg-brand-btn/80',
              c === 'A' && 'bg-danger/80',
              c === 'L' && 'bg-warning/70',
            )}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-4 text-[0.6875rem] text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-brand-btn/80" />Present</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-warning/70" />Late</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-danger/80" />Absent</span>
      </div>
    </div>
  )
}

function MessagesArt() {
  return (
    <div className="mt-6 space-y-2.5 text-[0.8125rem]">
      <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-canvas px-3.5 py-2.5 text-ink-soft">
        Good evening. Chidera’s second term balance of ₦45,000 is due Friday.
        Pay with the link below. Thank you.
      </div>
      <div className="ml-auto max-w-[70%] rounded-2xl rounded-br-md bg-brand-btn px-3.5 py-2.5 text-white">
        Paid now. Thank you 🙏
      </div>
      <p className="flex items-center justify-end gap-1 text-[0.6875rem] text-muted">
        <Check className="size-3 text-success" aria-hidden="true" />
        Receipt sent automatically
      </p>
    </div>
  )
}

function TimelineArt() {
  const items = [
    { t: 'Admitted to JSS1 A', d: 'Sep 2024' },
    { t: 'Term average 78%, 4th in class', d: 'Jul 2025' },
    { t: 'Fees cleared for 2nd term', d: 'Jan 2026' },
  ]
  return (
    <ul className="mt-6 space-y-3">
      {items.map((it) => (
        <li key={it.t} className="flex items-center gap-3">
          <span className="size-2 shrink-0 rounded-full bg-accent" />
          <span className="flex-1 text-sm text-ink">{it.t}</span>
          <span className="text-xs text-muted">{it.d}</span>
        </li>
      ))}
    </ul>
  )
}

function AssistantArt() {
  return (
    <div className="mt-6 rounded-2xl border border-line bg-canvas p-3">
      <p className="ml-auto w-fit max-w-[90%] rounded-xl bg-surface px-3 py-2 text-[0.8125rem] text-ink shadow-sm">
        Which SS2 families owe more than ₦100k?
      </p>
      <div className="mt-3 flex gap-2.5">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-btn text-white">
          <Sparkles className="size-3.5" aria-hidden="true" />
        </span>
        <div className="text-[0.8125rem] leading-relaxed text-ink-soft">
          <span className="font-semibold text-ink">7 families</span> owe ₦912,000 between
          them. I can draft a reminder for their parents.
          <span className="mt-2 flex gap-1.5">
            <span className="rounded-md bg-brand-btn px-2 py-1 text-[0.6875rem] font-semibold text-white">
              Draft reminder
            </span>
            <span className="rounded-md border border-line bg-surface px-2 py-1 text-[0.6875rem] font-semibold text-ink">
              Show list
            </span>
          </span>
        </div>
      </div>
    </div>
  )
}

function AuditArt() {
  const rows = [
    ['09:14', 'Bursar recorded ₦85,000'],
    ['10:02', 'HOD approved SS2 Science'],
    ['11:47', 'Admin changed JSS1 fee'],
  ]
  return (
    <ul className="mt-6 divide-y divide-line-soft rounded-2xl border border-line bg-canvas font-mono text-[0.75rem]">
      {rows.map(([t, e]) => (
        <li key={t} className="flex gap-3 px-3 py-2">
          <span className="text-muted">{t}</span>
          <span className="text-ink-soft">{e}</span>
        </li>
      ))}
    </ul>
  )
}

export function Features() {
  return (
    <section id="features" className="relative scroll-mt-24 py-24 sm:py-32">
      <div aria-hidden="true" className="lp-dots absolute inset-0 -z-10 opacity-60 [mask-image:radial-gradient(ellipse_at_top,#000,transparent_70%)]" />
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          title={
            <>
              One school. One record.
              <br className="hidden sm:block" />{' '}
              <span className="italic text-brand-btn">No more scattered files.</span>
            </>
          }
          lead="EduOS replaces the spreadsheets, paper registers, notebooks and WhatsApp threads with one system your whole staff can use, on a phone or a laptop."
        />

        <div className="mt-16 grid gap-4 md:grid-cols-6 lg:gap-5">
          <Reveal className="md:col-span-4">
            <SpotlightCard className="h-full p-6 sm:p-8">
              <CardHead
                icon={<Wallet className="size-5" aria-hidden="true" />}
                title="Fees you can actually see"
                body="Bill every class in minutes, record bank transfers and cash, and see who owes what by class, family or term. Receipts go out on their own."
              />
              <FeesArt />
            </SpotlightCard>
          </Reveal>

          <Reveal delay={80} className="md:col-span-2">
            <SpotlightCard className="h-full p-6 sm:p-8">
              <CardHead
                icon={<BadgeCheck className="size-5" aria-hidden="true" />}
                title="Results with an approval chain"
                body="Scores move from teacher to HOD to principal. Nothing reaches parents until the last signature."
              />
              <ApprovalArt />
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-2">
            <SpotlightCard className="h-full p-6 sm:p-8">
              <CardHead
                icon={<CalendarCheck className="size-5" aria-hidden="true" />}
                title="Attendance in 60 seconds"
                body="Teachers tick the register on their phone. You see who is missing before assembly ends."
              />
              <AttendanceArt />
            </SpotlightCard>
          </Reveal>

          <Reveal delay={80} className="md:col-span-2">
            <SpotlightCard className="h-full p-6 sm:p-8">
              <CardHead
                icon={<MessagesSquare className="size-5" aria-hidden="true" />}
                title="Parents stay in the loop"
                body="Reminders, results and notices go to parents in the school’s name, by WhatsApp or SMS."
              />
              <MessagesArt />
            </SpotlightCard>
          </Reveal>

          <Reveal delay={160} className="md:col-span-2">
            <SpotlightCard className="h-full p-6 sm:p-8">
              <CardHead
                icon={<GraduationCap className="size-5" aria-hidden="true" />}
                title="A timeline for every learner"
                body="Admission, results, fees, attendance and notes on one page, from JSS1 to SS3."
              />
              <TimelineArt />
            </SpotlightCard>
          </Reveal>

          <Reveal className="md:col-span-3">
            <SpotlightCard className="h-full p-6 sm:p-8">
              <CardHead
                icon={<Sparkles className="size-5" aria-hidden="true" />}
                title="Ask EduOS anything"
                body="The built-in assistant knows your school. Ask in plain English and get answers, lists and drafts in seconds."
              />
              <AssistantArt />
            </SpotlightCard>
          </Reveal>

          <Reveal delay={80} className="md:col-span-3">
            <SpotlightCard className="h-full p-6 sm:p-8">
              <CardHead
                icon={<ScrollText className="size-5" aria-hidden="true" />}
                title="Every change is on record"
                body="Who changed a fee, approved a result or edited a score, and when. Proprietors can check from anywhere."
              />
              <AuditArt />
            </SpotlightCard>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
