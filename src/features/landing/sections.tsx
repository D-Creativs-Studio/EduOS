import * as Accordion from '@radix-ui/react-accordion'
import {
  BadgeCheck,
  BookOpen,
  Briefcase,
  CalendarCheck,
  ChevronDown,
  ClipboardCheck,
  Crown,
  GraduationCap,
  Heart,
  MessagesSquare,
  Palette,
  School,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { cn } from '@/lib/utils'
import { NAV_LINKS } from './content'
import { CountUp, Marquee, Reveal, SectionHeading, ShimmerLink } from './primitives'

const YEAR = new Date().getFullYear()

/* ---------------- Module strip (marquee) ---------------- */

const MODULES = [
  { icon: School, label: 'School profile' },
  { icon: GraduationCap, label: 'Students' },
  { icon: Users, label: 'Staff' },
  { icon: BookOpen, label: 'Classes' },
  { icon: CalendarCheck, label: 'Attendance' },
  { icon: ClipboardCheck, label: 'Results & report cards' },
  { icon: Wallet, label: 'Fees & receipts' },
  { icon: Workflow, label: 'Workflows' },
  { icon: BadgeCheck, label: 'Approvals' },
  { icon: MessagesSquare, label: 'Parent messages' },
  { icon: ScrollText, label: 'Audit log' },
  { icon: Sparkles, label: 'AI assistant' },
]

export function ModuleStrip() {
  return (
    <section aria-label="What EduOS includes" className="border-y border-line bg-surface py-6">
      <Marquee duration={45}>
        {MODULES.map(({ icon: Icon, label }) => (
          <span
            key={label}
            className="mx-2 inline-flex items-center gap-2 rounded-full border border-line bg-canvas px-4 py-2 text-sm font-medium text-ink-soft"
          >
            <Icon className="size-4 text-brand-btn" aria-hidden="true" />
            {label}
          </span>
        ))}
      </Marquee>
    </section>
  )
}

/* ---------------- Numbers ---------------- */

const STATS = [
  { to: 10, suffix: ' min', label: 'to set up your school', note: 'Account, term and workflows' },
  { to: 60, suffix: 's', label: 'to take a class register', note: 'On any phone' },
  { to: 5, suffix: '', label: 'ready-made workflows', note: 'Fees, results, leave and more' },
  { to: 0, suffix: '', label: 'lines of code', note: 'If you can use WhatsApp, you can use EduOS' },
]

export function Stats() {
  return (
    <section className="px-5 py-20 sm:px-8 sm:py-24">
      <div className="mx-auto grid max-w-6xl grid-cols-2 gap-px overflow-hidden rounded-3xl border border-line bg-line md:grid-cols-4">
        {STATS.map((s, i) => (
          <Reveal key={s.label} delay={i * 80} className="bg-surface p-6 sm:p-8">
            <p className="font-display text-4xl text-brand-btn sm:text-5xl">
              <CountUp to={s.to} suffix={s.suffix} />
            </p>
            <p className="mt-2 text-sm font-semibold text-ink">{s.label}</p>
            <p className="mt-1 text-xs text-muted">{s.note}</p>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

/* ---------------- How it works ---------------- */

const STEPS = [
  {
    n: '01',
    title: 'Create your school',
    body: 'Add your school’s name and your details, then confirm your email. You get a school ID your staff use to join.',
  },
  {
    n: '02',
    title: 'Set the session and term',
    body: 'Pick the academic session, the current term and its dates. Classes, fees and results follow the calendar from then on.',
  },
  {
    n: '03',
    title: 'Switch on workflows',
    body: 'Choose the routines EduOS should run for you: fee reminders, result approvals, absence alerts and more.',
  },
  {
    n: '04',
    title: 'Invite your staff',
    body: 'Bursar, teachers and HODs sign in with the roles you give them. Everyone sees what they need, nothing more.',
  },
]

export function HowItWorks() {
  return (
    <section id="how" className="relative scroll-mt-24 overflow-hidden bg-surface py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          title={
            <>
              Up and running <span className="italic text-brand-btn">before break time.</span>
            </>
          }
          lead="No installation, no training week, no IT person. Set up from your phone in about ten minutes."
        />

        <ol className="relative mt-16 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          <span
            aria-hidden="true"
            className="absolute left-0 right-0 top-7 hidden h-px bg-gradient-to-r from-transparent via-line-strong to-transparent lg:block"
          />
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.n} delay={i * 110} className="relative">
              <span className="relative z-10 grid size-14 place-items-center rounded-2xl border border-line bg-canvas font-display text-xl text-brand-btn shadow-card">
                {s.n}
              </span>
              <h3 className="mt-5 text-lg font-semibold tracking-tight text-ink">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{s.body}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  )
}

/* ---------------- Roles ---------------- */

const ROLES = [
  {
    id: 'proprietor',
    icon: Crown,
    role: 'Proprietor',
    headline: 'Know how the school is doing without a phone call.',
    points: [
      'Fees collected and outstanding, live, by class and term',
      'Every change to fees, scores and staff on the audit log',
      'Check in from anywhere, on any device',
    ],
  },
  {
    id: 'principal',
    icon: School,
    role: 'Principal',
    headline: 'Approve results and leave in a tap, not a pile of paper.',
    points: [
      'Results reach you only after the HOD has signed off',
      'See which classes have not marked attendance by 9am',
      'Ask the assistant for any list or summary you need',
    ],
  },
  {
    id: 'bursar',
    icon: Briefcase,
    role: 'Bursar',
    headline: 'Stop chasing parents one by one.',
    points: [
      'Record transfers and cash, and receipts go out on their own',
      'Reminders follow up on unpaid balances by themselves',
      'Know exactly who owes what, in seconds',
    ],
  },
  {
    id: 'teacher',
    icon: UserRound,
    role: 'Teacher',
    headline: 'Spend the morning teaching, not filling forms.',
    points: [
      'Take the register on your phone in under a minute',
      'Enter scores once; the report card builds itself',
      'Request leave and see the approval move',
    ],
  },
  {
    id: 'parent',
    icon: Heart,
    role: 'Parents',
    headline: 'Hear from the school before they have to ask.',
    points: [
      'Fee reminders and receipts by WhatsApp or SMS',
      'Absence alerts the same evening',
      'Report cards once they are approved',
    ],
  },
]

export function Roles() {
  const [active, setActive] = useState(ROLES[0].id)
  const r = ROLES.find((x) => x.id === active) ?? ROLES[0]
  return (
    <section className="py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          title={
            <>
              Each person sees <span className="italic text-brand-btn">just what they need.</span>
            </>
          }
        />

        <Reveal className="mt-12">
          <div
            role="tablist"
            aria-label="Roles"
            className="mx-auto flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-surface p-1 shadow-card"
          >
            {ROLES.map(({ id, icon: Icon, role }) => (
              <button
                key={id}
                type="button"
                role="tab"
                id={`role-tab-${id}`}
                aria-selected={id === active}
                aria-controls="role-panel"
                onClick={() => setActive(id)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors',
                  id === active ? 'bg-brand-btn text-white' : 'text-ink-soft hover:bg-canvas',
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {role}
              </button>
            ))}
          </div>

          <div
            id="role-panel"
            role="tabpanel"
            aria-labelledby={`role-tab-${r.id}`}
            className="mx-auto mt-8 max-w-4xl"
          >
            <div
              key={r.id}
              className="animate-rise grid items-center gap-8 rounded-[2rem] border border-line bg-surface p-6 shadow-card sm:p-10 md:grid-cols-[1fr_1.1fr]"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                  {r.role}
                </p>
                <h3 className="mt-3 font-display text-3xl leading-tight text-ink sm:text-[2.25rem]">
                  {r.headline}
                </h3>
              </div>
              <ul className="space-y-3">
                {r.points.map((p) => (
                  <li
                    key={p}
                    className="flex items-start gap-3 rounded-2xl bg-canvas px-4 py-3.5 text-sm text-ink"
                  >
                    <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand-btn text-white">
                      <svg viewBox="0 0 12 12" className="size-3" aria-hidden="true">
                        <path d="M2.5 6.2 5 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

/* ---------------- Trust row ---------------- */

const TRUST = [
  {
    icon: Smartphone,
    title: 'Made for phones first',
    body: 'Every screen works on a small Android phone, not only on the office laptop.',
  },
  {
    icon: Palette,
    title: 'Your school’s brand',
    body: 'Your logo, colours and motto on the dashboard, report cards and messages.',
  },
  {
    icon: ShieldCheck,
    title: 'Access by role',
    body: 'Teachers, bursars and HODs only see their part. Every change is on the audit log.',
  },
]

export function Trust() {
  return (
    <section className="pb-24 sm:pb-32">
      <div className="mx-auto grid max-w-6xl gap-4 px-5 sm:px-8 md:grid-cols-3">
        {TRUST.map(({ icon: Icon, title, body }, i) => (
          <Reveal key={title} delay={i * 90} className="flex gap-4 rounded-3xl border border-line bg-surface p-6">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block font-semibold text-ink">{title}</span>
              <span className="mt-1 block text-sm leading-relaxed text-ink-soft">{body}</span>
            </span>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

/* ---------------- FAQ ---------------- */

const FAQS = [
  {
    q: 'Do I need anyone technical to set up EduOS?',
    a: 'No. If you can send a WhatsApp message, you can set up EduOS. Setup takes about ten minutes, and workflows are switched on with a toggle, with no code.',
  },
  {
    q: 'Does it work on phones?',
    a: 'Yes. EduOS is built for phones first. Teachers can take registers and enter scores on a small Android phone, and the full dashboard works on a laptop too.',
  },
  {
    q: 'Can EduOS use our school’s logo and colours?',
    a: 'Yes. Add your logo, colour and motto during setup, and EduOS uses them across the dashboard, report cards and the messages parents receive.',
  },
  {
    q: 'Who can see our school’s data?',
    a: 'Only the people you invite, and each role sees only its part: a teacher sees their classes, the bursar sees fees. Every change is recorded on the audit log.',
  },
  {
    q: 'What is a workflow?',
    a: 'A routine EduOS runs for you. For example: when fees are unpaid 21 days after the due date, send the parent a WhatsApp reminder, wait 7 days, then lock results until the balance is cleared.',
  },
  {
    q: 'How much does EduOS cost?',
    a: 'EduOS is free while it is in preview. We will tell every school well before paid plans begin, and nothing changes without your say.',
  },
]

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-24 bg-surface py-24 sm:py-32">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr]">
        <Reveal>
          <h2 className="font-display text-4xl leading-[1.06] text-ink sm:text-5xl">
            Questions schools ask us.
          </h2>
          <p className="mt-4 text-ink-soft">
            Still unsure? Set up a demo school. It takes ten minutes and you can
            delete it any time.
          </p>
        </Reveal>

        <Reveal delay={80}>
          <Accordion.Root type="single" collapsible defaultValue="item-0" className="space-y-3">
            {FAQS.map((f, i) => (
              <Accordion.Item
                key={f.q}
                value={`item-${i}`}
                className="overflow-hidden rounded-2xl border border-line bg-canvas transition-colors data-[state=open]:border-brand-btn/30 data-[state=open]:bg-surface data-[state=open]:shadow-card"
              >
                <Accordion.Header>
                  <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[0.9375rem] font-semibold text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20">
                    {f.q}
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface ring-1 ring-line transition-transform duration-300 group-data-[state=open]:rotate-180 group-data-[state=open]:bg-brand-btn group-data-[state=open]:text-white group-data-[state=open]:ring-brand-btn">
                      <ChevronDown className="size-4" aria-hidden="true" />
                    </span>
                  </Accordion.Trigger>
                </Accordion.Header>
                <Accordion.Content className="px-5 pb-5 text-sm leading-relaxed text-ink-soft">
                  {f.a}
                </Accordion.Content>
              </Accordion.Item>
            ))}
          </Accordion.Root>
        </Reveal>
      </div>
    </section>
  )
}

/* ---------------- Final call to action ---------------- */

export function FinalCta({ signedUp }: { signedUp: boolean }) {
  return (
    <section className="px-3 py-24 sm:px-5 sm:py-32">
      <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-[2.5rem] bg-[#08271c] px-6 py-20 text-center text-[#f3efe4] sm:px-12 sm:py-28">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="lp-aurora absolute left-1/2 top-0 size-[40rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#2ee592] opacity-20 blur-[120px]" />
          <div className="lp-grid absolute inset-0" />
          <div className="absolute -bottom-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full border border-white/10" />
          <div className="absolute -bottom-56 left-1/2 size-[48rem] -translate-x-1/2 rounded-full border border-white/[0.06]" />
        </div>
        <div className="relative">
          <h2 className="mx-auto max-w-3xl font-display text-4xl leading-[1.04] text-white sm:text-6xl">
            Give your school its <span className="italic text-[#9ff0c7]">mornings back.</span>
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-white/70 sm:text-lg">
            Set up EduOS today and let fees, results and parent messages take
            care of themselves from next week.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <ShimmerLink to={signedUp ? '/app' : '/onboarding/account'}>
              {signedUp ? 'Open your dashboard' : 'Set up your school free'}
            </ShimmerLink>
            {signedUp ? null : (
              <Link
                to="/signin"
                className="inline-flex h-12 items-center rounded-full px-5 text-[0.9375rem] font-semibold text-white/80 transition-colors hover:text-white"
              >
                I already have an account
              </Link>
            )}
          </div>
        </div>
      </Reveal>
    </section>
  )
}

/* ---------------- Footer ---------------- */

export function Footer() {
  return (
    <footer className="relative overflow-hidden border-t border-line bg-canvas pt-16">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-5 sm:px-8 md:flex-row md:items-start md:justify-between">
        <div className="max-w-xs">
          <Logo />
          <p className="mt-4 text-sm leading-relaxed text-ink-soft">
            The no-code operating system for Nigerian private schools.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-10 text-sm sm:grid-cols-3">
          <div>
            <p className="font-semibold text-ink">Product</p>
            <ul className="mt-3 space-y-2 text-ink-soft">
              {NAV_LINKS.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className="hover:text-brand-btn">{l.label}</a>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-semibold text-ink">Get started</p>
            <ul className="mt-3 space-y-2 text-ink-soft">
              <li><Link to="/onboarding/account" className="hover:text-brand-btn">Create a school</Link></li>
              <li><Link to="/signin" className="hover:text-brand-btn">Sign in</Link></li>
            </ul>
          </div>
        </div>
      </div>

      <div className="mx-auto mt-14 flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-6 text-xs text-muted sm:px-8">
        <span>© {YEAR} EduOS. Made in Nigeria.</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-success" /> v1.0 preview
        </span>
      </div>

      <p
        aria-hidden="true"
        className="pointer-events-none select-none bg-gradient-to-b from-ink/[0.08] to-transparent bg-clip-text text-center font-display text-[24vw] leading-[0.8] text-transparent"
      >
        EduOS
      </p>
    </footer>
  )
}
