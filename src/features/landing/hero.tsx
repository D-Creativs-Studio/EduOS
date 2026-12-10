import {
  BadgeCheck,
  Bell,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  MessagesSquare,
  Play,
  School,
  Sparkles,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { EduosMark } from '@/components/brand/eduos-mark'
import { ShimmerLink } from './primitives'
import { prefersReducedMotion } from './use-in-view'

const WORDS = ['Fees', 'Results', 'Attendance', 'Approvals', 'Parent messages']

function RotatingWord() {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (prefersReducedMotion()) return
    const t = window.setInterval(() => setI((n) => (n + 1) % WORDS.length), 2400)
    return () => window.clearInterval(t)
  }, [])
  return (
    <span className="relative inline-block">
      <span className="sr-only">Fees, results, attendance, approvals and parent messages</span>
      <span
        key={WORDS[i]}
        aria-hidden="true"
        className="lp-word -mx-[0.06em] bg-gradient-to-r px-[0.06em] pr-[0.14em] from-[#9ff0c7] via-[#e9f7ee] to-[#f0b48a] bg-clip-text italic text-transparent"
        style={{ fontVariationSettings: "'SOFT' 100, 'WONK' 1" }}
      >
        {WORDS[i]}
      </span>
    </span>
  )
}

/** Tilted preview that flattens as you scroll (container-scroll pattern). */
function useScrollTilt() {
  const ref = useRef<HTMLDivElement>(null)
  const [reduced] = useState(prefersReducedMotion)
  const [p, setP] = useState(0)
  useEffect(() => {
    if (reduced) return
    let raf = 0
    const update = () => {
      raf = 0
      const el = ref.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      // 0 when the preview's top is at the bottom of the screen, 1 when it
      // has risen to 25% from the top.
      const t = (vh - r.top) / (vh * 0.75)
      setP(Math.max(0, Math.min(1, t)))
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [reduced])
  return [ref, reduced ? 1 : p] as const
}

const BEAMS = [
  { left: '12%', dur: 8, delay: 0 },
  { left: '27%', dur: 11, delay: 3 },
  { left: '48%', dur: 9, delay: 5.5 },
  { left: '66%', dur: 12, delay: 1.5 },
  { left: '84%', dur: 10, delay: 6.5 },
]

export function Hero({ signedUp }: { signedUp: boolean }) {
  const [tiltRef, p] = useScrollTilt()

  return (
    <section
      id="top"
      className="relative isolate overflow-hidden bg-[#08271c] pb-10 pt-32 text-[#f3efe4] sm:pt-40"
    >
      {/* Background: aurora blobs, grid, falling beams */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="lp-aurora absolute -left-1/4 -top-1/3 size-[70vw] max-w-[900px] rounded-full bg-[#11603f] opacity-60 blur-[120px]" />
        <div
          className="lp-aurora absolute -right-1/4 top-0 size-[55vw] max-w-[700px] rounded-full bg-[#b55f35] opacity-25 blur-[130px]"
          style={{ animationDelay: '-6s' }}
        />
        <div
          className="lp-aurora absolute left-1/3 top-1/3 size-[40vw] max-w-[520px] rounded-full bg-[#2ee592] opacity-15 blur-[120px]"
          style={{ animationDelay: '-11s' }}
        />
        <div className="lp-grid absolute inset-0" />
        {BEAMS.map((b) => (
          <span
            key={b.left}
            className="lp-beam absolute top-0 h-40 w-px bg-gradient-to-b from-transparent via-[#7cf0b6] to-transparent"
            style={
              {
                left: b.left,
                '--lp-dur': `${b.dur}s`,
                '--lp-delay': `${b.delay}s`,
              } as CSSProperties
            }
          />
        ))}
        <div className="absolute inset-x-0 bottom-0 h-64 bg-gradient-to-b from-transparent to-[#08271c]" />
      </div>

      <div className="mx-auto max-w-6xl px-5 text-center sm:px-8">
        <a
          href="#workflows"
          className="animate-rise group inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.06] py-1 pl-1 pr-3.5 text-xs backdrop-blur-md transition-colors hover:border-white/25 sm:text-[0.8125rem]"
        >
          <span className="inline-flex items-center gap-1 rounded-full bg-[#f3efe4] px-2 py-0.5 text-[0.6875rem] font-bold text-[#08271c]">
            <Sparkles className="size-3" aria-hidden="true" /> New
          </span>
          <span className="lp-shimmer-text font-medium">
            No-code workflows and an AI assistant for your school
          </span>
        </a>

        <h1 className="animate-rise mx-auto mt-7 max-w-4xl font-display text-[clamp(2.25rem,7.4vw,5.25rem)] leading-[1.04] text-white">
          <RotatingWord />
          <br />
          that run themselves.
        </h1>

        <p
          className="animate-rise mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/70 sm:text-lg"
          style={{ animationDelay: '80ms', animationFillMode: 'both' }}
        >
          EduOS is the operating system for Nigerian private schools. Students,
          staff, fees, results and parent messages live in one calm place, and
          the routine follow-ups run on workflows you set up without code.
        </p>

        <div
          className="animate-rise mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row"
          style={{ animationDelay: '160ms', animationFillMode: 'both' }}
        >
          <ShimmerLink to={signedUp ? '/app' : '/onboarding/account'}>
            {signedUp ? 'Open your dashboard' : 'Set up your school free'}
          </ShimmerLink>
          <a
            href="#how"
            className="inline-flex h-12 items-center gap-2.5 rounded-full border border-white/15 bg-white/[0.04] px-5 text-[0.9375rem] font-semibold text-white/90 backdrop-blur-md transition-colors hover:bg-white/10"
          >
            <span className="grid size-6 place-items-center rounded-full bg-white/15">
              <Play className="size-3 fill-current" aria-hidden="true" />
            </span>
            See how it works
          </a>
        </div>

        <p className="mt-5 text-xs text-white/45">
          Set up in about 10 minutes · No card needed · Works on any phone
        </p>
      </div>

      {/* Product preview */}
      <div
        ref={tiltRef}
        className="relative mx-auto mt-16 max-w-6xl px-4 sm:mt-20 sm:px-8"
        style={{ perspective: '1400px' }}
      >
        <div
          className="relative"
          style={{
            transform: `rotateX(${(1 - p) * 22}deg) scale(${0.9 + p * 0.1}) translateY(${(1 - p) * -10}px)`,
            transformOrigin: 'center top',
            transition: 'transform 80ms linear',
          }}
        >
          <div
            aria-hidden="true"
            className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-[radial-gradient(60%_60%_at_50%_40%,rgb(46_229_146/0.35),transparent_70%)] blur-2xl"
          />
          <div className="rounded-[1.75rem] border border-white/15 bg-white/[0.06] p-2 shadow-[0_40px_120px_-30px_rgb(0_0_0/0.8)] backdrop-blur-md sm:p-3">
            <DashboardMock />
          </div>

          <FloatCard
            className="-left-3 top-[18%] hidden md:flex lg:-left-10"
            delay={0}
            icon={<Wallet className="size-4" />}
            tint="bg-[#e5f3eb] text-[#157347]"
            title="₦85,000 received"
            sub="Adaeze Nwosu · JSS2 · just now"
          />
          <FloatCard
            className="-right-3 top-[40%] hidden md:flex lg:-right-10"
            delay={1.5}
            icon={<BadgeCheck className="size-4" />}
            tint="bg-[#e7f1ea] text-[#14523a]"
            title="SS2 results approved"
            sub="HOD → Principal · 2 steps"
          />
          <FloatCard
            className="bottom-[10%] left-[8%] hidden lg:flex"
            delay={3}
            icon={<Bell className="size-4" />}
            tint="bg-[#f7ece2] text-[#b55f35]"
            title="41 fee reminders sent"
            sub="WhatsApp · JSS3 and SS2 parents"
          />
        </div>
      </div>
    </section>
  )
}

function FloatCard({
  className,
  delay,
  icon,
  tint,
  title,
  sub,
}: {
  className?: string
  delay: number
  icon: ReactNode
  tint: string
  title: string
  sub: string
}) {
  return (
    <div
      aria-hidden="true"
      className={`lp-float absolute z-10 items-center gap-3 rounded-2xl border border-white/60 bg-white/90 py-2.5 pl-2.5 pr-4 text-left shadow-[0_20px_50px_-15px_rgb(0_0_0/0.5)] backdrop-blur-xl ${className}`}
      style={{ '--lp-delay': `${delay}s` } as CSSProperties}
    >
      <span className={`grid size-9 place-items-center rounded-xl ${tint}`}>{icon}</span>
      <span>
        <span className="block text-[0.8125rem] font-semibold text-[#18231e]">{title}</span>
        <span className="block text-[0.6875rem] text-[#6b756f]">{sub}</span>
      </span>
    </div>
  )
}

const MOCK_NAV = [
  { icon: LayoutDashboard, label: 'Overview', active: true },
  { icon: School, label: 'School' },
  { icon: GraduationCap, label: 'Students' },
  { icon: Users, label: 'Staff' },
  { icon: BookOpen, label: 'Classes' },
  { icon: CalendarCheck, label: 'Attendance' },
  { icon: ClipboardCheck, label: 'Results', badge: 2 },
  { icon: Wallet, label: 'Fees' },
  { icon: Workflow, label: 'Workflows' },
  { icon: BadgeCheck, label: 'Approvals', badge: 3 },
  { icon: MessagesSquare, label: 'Messages' },
]

const MOCK_KPIS = [
  { label: 'Students', value: '412', note: '18 classes · 34 staff', c: 'text-[#18231e]' },
  { label: 'Collected this term', value: '₦14.2M', note: '78% of ₦18.2M', c: 'text-[#14523a]' },
  { label: 'Outstanding', value: '₦4.0M', note: '96 families', c: 'text-[#a3300b]' },
  { label: 'Attendance today', value: '93%', note: '29 absent', c: 'text-[#9a5f0a]' },
]

const MOCK_BARS = [
  { cls: 'JSS1', paid: 86 },
  { cls: 'JSS2', paid: 81 },
  { cls: 'JSS3', paid: 74 },
  { cls: 'SS1', paid: 79 },
  { cls: 'SS2', paid: 72 },
  { cls: 'SS3', paid: 83 },
]

/** A still picture of the Overview screen, drawn in light colours always. */
function DashboardMock() {
  return (
    <div
      aria-label="EduOS dashboard preview"
      role="img"
      className="overflow-hidden rounded-[1.25rem] bg-[#f7f4ee] text-left text-[#18231e]"
    >
      {/* window bar */}
      <div className="flex items-center gap-2 border-b border-[#e5e0d6] bg-white px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-[#e5604f]" />
        <span className="size-2.5 rounded-full bg-[#e2ad52]" />
        <span className="size-2.5 rounded-full bg-[#5cc996]" />
        <span className="mx-auto hidden rounded-md bg-[#f1eee7] px-12 py-1 text-[0.625rem] text-[#6b756f] sm:block">
          app.eduos.ng
        </span>
      </div>
      <div className="flex">
        {/* rail */}
        <div className="hidden w-48 shrink-0 flex-col gap-0.5 bg-[#0d3b2a] p-3 lg:flex">
          <div className="mb-3 flex items-center gap-2 px-1.5">
            <span className="grid size-7 place-items-center rounded-lg bg-white text-[#0c5b3c]">
              <EduosMark className="size-5" />
            </span>
            <span className="text-[0.75rem] font-semibold text-white">Greenfield College</span>
          </div>
          {MOCK_NAV.map(({ icon: Icon, label, active, badge }) => (
            <span
              key={label}
              className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[0.6875rem] ${
                active ? 'bg-white/12 text-white' : 'text-[#9cc2b0]'
              }`}
            >
              <Icon className="size-3.5" />
              <span className="flex-1">{label}</span>
              {badge ? (
                <span className="rounded-full bg-[#b4400b] px-1.5 text-[0.5625rem] font-bold text-white">
                  {badge}
                </span>
              ) : null}
            </span>
          ))}
        </div>

        {/* main */}
        <div className="min-w-0 flex-1 p-3 sm:p-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[0.625rem] text-[#6b756f] sm:text-[0.6875rem]">
                First term · 2026/2027 · Week 11
              </p>
              <p className="font-display text-base sm:text-xl">Good morning, Mrs. Okeke</p>
            </div>
            <span className="hidden items-center gap-1.5 rounded-full bg-[#e7f1ea] px-2.5 py-1 text-[0.625rem] font-semibold text-[#14523a] sm:inline-flex">
              <Sparkles className="size-3" /> Ask EduOS
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:gap-3 md:grid-cols-4">
            {MOCK_KPIS.map((k) => (
              <div key={k.label} className="rounded-xl border border-[#e5e0d6] bg-white p-2.5 sm:p-3">
                <p className="text-[0.5625rem] text-[#6b756f] sm:text-[0.625rem]">{k.label}</p>
                <p className={`mt-0.5 font-display text-base sm:text-2xl ${k.c}`}>{k.value}</p>
                <p className="text-[0.5625rem] text-[#6b756f] sm:text-[0.625rem]">{k.note}</p>
              </div>
            ))}
          </div>

          <div className="mt-2 grid gap-2 sm:mt-3 sm:gap-3 md:grid-cols-[1.3fr_1fr]">
            <div className="rounded-xl border border-[#e5e0d6] bg-white p-3">
              <p className="text-[0.6875rem] font-semibold">Fees paid by class</p>
              <div className="mt-3 flex h-24 items-end gap-2 sm:h-32 sm:gap-3">
                {MOCK_BARS.map((b) => (
                  <div key={b.cls} className="flex flex-1 flex-col items-center gap-1">
                    <div className="relative w-full flex-1 overflow-hidden rounded-md bg-[#f1eee7]">
                      <div
                        className="absolute inset-x-0 bottom-0 rounded-md bg-gradient-to-t from-[#14523a] to-[#2f8a63]"
                        style={{ height: `${b.paid}%` }}
                      />
                    </div>
                    <span className="text-[0.5625rem] text-[#6b756f]">{b.cls}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="hidden rounded-xl border border-[#e5e0d6] bg-white p-3 md:block">
              <p className="text-[0.6875rem] font-semibold">Waiting on you</p>
              <ul className="mt-2 space-y-2">
                {[
                  ['SS2 Science results', 'HOD approved'],
                  ['JSS3 B results', 'HOD approved'],
                  ['Leave: Miss Eze', '10 to 12 Dec'],
                ].map(([t, s]) => (
                  <li
                    key={t}
                    className="flex items-center justify-between gap-2 rounded-lg bg-[#f7f4ee] px-2.5 py-2"
                  >
                    <span>
                      <span className="block text-[0.6875rem] font-medium">{t}</span>
                      <span className="block text-[0.5625rem] text-[#6b756f]">{s}</span>
                    </span>
                    <span className="rounded-md bg-[#14523a] px-2 py-1 text-[0.5625rem] font-semibold text-white">
                      Review
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
