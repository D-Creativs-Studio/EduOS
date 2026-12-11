import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Compass,
  GraduationCap,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  ReactNode,
  RefObject,
} from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { EduosMark } from '@/components/brand/eduos-mark'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { useOnboarding } from '@/features/onboarding/state'
import { cn } from '@/lib/utils'
import { lockPageScroll } from '@/lib/scroll-lock'
import { endTour, goToStep, startTour, useTour } from './store'

interface TourStep {
  /** Page the step lives on. */
  route: string
  /** Value of the data-tour attribute to light up. None: a centred card. */
  target?: string
  title: string
  body: string
  /** Phones see this instead when the layout differs. */
  mobileBody?: string
}

const STEPS: TourStep[] = [
  {
    route: '/app',
    target: 'nav',
    title: 'Find your way around',
    body: 'Every part of your school lives in this sidebar. An orange count means something is waiting for you.',
    mobileBody:
      'Your main pages sit on this bar. Tap More for the rest: School, Staff, Results, Workflows and others.',
  },
  {
    route: '/app',
    target: 'overview-stats',
    title: 'Your school at a glance',
    body: 'Fees collected, attendance and what needs you today. These numbers update as your staff work.',
  },
  {
    route: '/app',
    target: 'page-actions',
    title: 'Quick actions',
    body: 'Send a message to parents or record a fee payment straight from the overview.',
  },
  {
    route: '/app',
    target: 'search',
    title: 'Search anything',
    body: "Type a student's name, admission number or receipt number to jump straight to it.",
  },
  {
    route: '/app/school',
    target: 'school-tabs',
    title: 'Set up your school',
    body: 'Your profile, term calendar, branding, grading scale and plan. Check Grading before teachers enter scores.',
  },
  {
    route: '/app/staff',
    target: 'page-actions',
    title: 'Register your team',
    body: 'Add each teacher here. EduOS emails them a login, and they choose their own password the first time they sign in.',
  },
  {
    route: '/app/students',
    target: 'page-actions',
    title: 'Add your students',
    body: 'Add students one at a time, or import a whole class from a CSV file.',
  },
  {
    route: '/app/attendance',
    target: 'page-actions',
    title: 'Daily registers',
    body: "Teachers take the register on their phones. You see who's absent before 9am.",
  },
  {
    route: '/app/results',
    target: 'page-actions',
    title: 'Results and report cards',
    body: 'Teachers submit scores, the HOD approves and you publish. Design how the report card looks from here.',
  },
  {
    route: '/app/fees',
    target: 'page-actions',
    title: 'Fees and payments',
    body: 'Set fee items for each class, record payments and send WhatsApp reminders to families who owe.',
  },
  {
    route: '/app/workflows',
    target: 'page-actions',
    title: 'Let EduOS do the routine work',
    body: 'Automations send absence alerts, fee reminders and more on their own. Start from a template.',
  },
  {
    route: '/app/messages',
    target: 'page-actions',
    title: 'Talk to parents and staff',
    body: 'Send announcements and reply to parents. Everything your workflows send shows up here too.',
  },
  {
    // Stays on the last page: the account menu is in the top bar everywhere.
    route: '/app/messages',
    target: 'account',
    title: 'Your account',
    body: 'Change your password or sign out here. You can take this tour again from this menu at any time.',
  },
  {
    route: '/app/messages',
    title: "You're ready to go",
    body: 'Pick one to get started, or close this and explore on your own.',
  },
]

const FIRST_TASKS = [
  { label: 'Register your staff', to: '/app/staff/register', icon: Users },
  { label: 'Add your students', to: '/app/students', icon: GraduationCap },
  { label: 'Set up fee items', to: '/app/fees', icon: Wallet },
]

const GAP = 12
const PAD = 4
/** How far the soft and the tight glow spread past the highlighted part. */
const GLOW = 12
const NEAR = 3

/**
 * Stops the page scrolling under the tour (wheel, touch, keys and the
 * scrollbar). The tour can still scroll the page itself to bring a target
 * into view. The scrollbar's width is kept as padding so nothing shifts.
 */
function useScrollLock() {
  useEffect(() => {
    const root = document.documentElement
    const body = document.body
    const gutter = window.innerWidth - root.clientWidth
    const before = {
      overscroll: root.style.overscrollBehavior,
      padding: body.style.paddingRight,
    }
    const release = lockPageScroll()
    root.style.overscrollBehavior = 'none'
    if (gutter > 0) body.style.paddingRight = `${gutter}px`

    // iOS Safari ignores overflow: hidden for touch scrolling.
    const stopTouch = (event: TouchEvent) => {
      if (event.cancelable) event.preventDefault()
    }
    const stopWheel = (event: WheelEvent) => event.preventDefault()
    document.addEventListener('touchmove', stopTouch, { passive: false })
    document.addEventListener('wheel', stopWheel, { passive: false })
    return () => {
      release()
      root.style.overscrollBehavior = before.overscroll
      body.style.paddingRight = before.padding
      document.removeEventListener('touchmove', stopTouch)
      document.removeEventListener('wheel', stopWheel)
    }
  }, [])
}

interface Box {
  top: number
  left: number
  width: number
  height: number
}

/** The first element with this data-tour value that is actually on screen. */
function findTarget(name: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)
  for (const el of all) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
  }
  return null
}

/** True when the element (or a parent) is fixed or sticky, so scrolling won't move it. */
function isPinned(el: HTMLElement) {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    const position = getComputedStyle(node).position
    if (position === 'fixed' || position === 'sticky') return true
  }
  return false
}

function sameBox(a: Box | null, b: Box | null) {
  if (!a || !b) return a === b
  return (
    Math.round(a.top) === Math.round(b.top) &&
    Math.round(a.left) === Math.round(b.left) &&
    Math.round(a.width) === Math.round(b.width) &&
    Math.round(a.height) === Math.round(b.height)
  )
}

function useViewport() {
  const [size, setSize] = useState(() => ({
    w: window.innerWidth,
    h: window.innerHeight,
  }))
  useEffect(() => {
    const update = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return size
}

/**
 * Follows the step's target around the screen: waits for it to appear (pages
 * show a loader first), scrolls it into view, and keeps its box current as
 * the page scrolls or reflows. Gives up after a few seconds and returns null,
 * which shows the card in the middle instead.
 */
function useTargetBox(step: number, target: string | undefined, ready: boolean) {
  // Tagged with the step, so we know when the box is still the last step's.
  const [found, setFound] = useState<{
    step: number
    box: Box | null
    gaveUp: boolean
  }>({ step: -1, box: null, gaveUp: false })

  useEffect(() => {
    if (!target || !ready) return

    let frame = 0
    let el: HTMLElement | null = null
    let scrolled = false
    const started = performance.now()
    let last: Box | null = null

    const tick = () => {
      if (!el || !el.isConnected) el = findTarget(target)
      if (el) {
        const r = el.getBoundingClientRect()
        if (!scrolled) {
          scrolled = true
          if (!isPinned(el) && (r.top < 80 || r.bottom > window.innerHeight - 120)) {
            // Tall targets go just under the top bar, leaving the rest of the
            // screen for the card; short ones go in the middle.
            if (r.height > window.innerHeight * 0.4) {
              window.scrollBy({ top: r.top - 84, behavior: 'smooth' })
            } else {
              el.scrollIntoView({ block: 'center', behavior: 'smooth' })
            }
          }
        }
        const next = { top: r.top, left: r.left, width: r.width, height: r.height }
        if (!sameBox(last, next)) {
          last = next
          setFound({ step, box: next, gaveUp: false })
        }
      } else if (performance.now() - started > 4000) {
        setFound({ step, box: null, gaveUp: true })
        return
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [step, target, ready])

  const current = found.step === step
  // Keep the previous step's box while the next target is found, so the
  // highlight glides from one to the other instead of vanishing. Steps with
  // no target sit in the middle.
  const box = target ? found.box : null
  const searching = Boolean(target) && !(current && (found.box || found.gaveUp))
  return { box, searching }
}

/** The same imports App.tsx loads each screen with (the bundler shares them). */
const PRELOAD: Record<string, () => Promise<unknown>> = {
  '/app': () => import('@/features/dashboard/dashboard'),
  '/app/attendance': () => import('@/features/attendance/attendance-page'),
  '/app/fees': () => import('@/features/fees/fees-page'),
  '/app/messages': () => import('@/features/messages/messages-page'),
  '/app/results': () => import('@/features/results/results-page'),
  '/app/school': () => import('@/features/school/school-page'),
  '/app/staff': () => import('@/features/staff/staff-page'),
  '/app/students': () => import('@/features/students/students-page'),
  '/app/workflows': () => import('@/features/workflows/workflows-page'),
}

/** The spinning glow layer must cover the frame at any angle: its diagonal. */
function spinSize(width: number, height: number) {
  return { '--tour-d': `${Math.ceil(Math.hypot(width, height))}px` } as CSSProperties
}

/** Where the card goes: beside tall targets, else below or above, else docked. */
function placeCard(box: Box | null, card: { w: number; h: number }, vw: number, vh: number) {
  if (!box) {
    return {
      top: Math.max(GAP, (vh - card.h) / 2),
      left: Math.max(GAP, (vw - card.w) / 2),
    }
  }
  const clampLeft = (x: number) => Math.min(Math.max(GAP, x), vw - card.w - GAP)
  const clampTop = (y: number) => Math.min(Math.max(GAP, y), vh - card.h - GAP)

  const tall = box.height > vh * 0.55
  if (tall && box.left + box.width + GAP * 2 + card.w <= vw) {
    return { top: clampTop(box.top + 96), left: box.left + box.width + PAD + GAP }
  }
  const centreX = clampLeft(box.left + box.width / 2 - card.w / 2)
  const below = box.top + box.height + PAD + GAP
  if (below + card.h <= vh - GAP) return { top: below, left: centreX }
  const above = box.top - PAD - GAP - card.h
  if (above >= GAP) return { top: above, left: centreX }
  // No room either side (a tall target on a short phone): dock the card at
  // the bottom; the highlight is trimmed to stop above it.
  return { top: vh - card.h - GAP, left: centreX }
}

function TourCard({
  index,
  onNext,
  onBack,
  onClose,
  onTask,
  style,
  cardRef,
  mobile,
  hidden,
}: {
  index: number
  onNext: () => void
  onBack: () => void
  onClose: () => void
  onTask: (to: string) => void
  style: CSSProperties
  cardRef: RefObject<HTMLDivElement | null>
  mobile: boolean
  /** Between steps: faded out and not reachable, but still mounted. */
  hidden: boolean
}) {
  const step = STEPS[index]
  const last = index === STEPS.length - 1
  const body = mobile && step.mobileBody ? step.mobileBody : step.body

  // Keep Tab inside the card while the tour is open.
  function trapFocus(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Tab') return
    const items = cardRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), a[href]',
    )
    if (!items?.length) return
    const first = items[0]
    const end = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      end.focus()
    } else if (!event.shiftKey && document.activeElement === end) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div
      ref={cardRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
      tabIndex={-1}
      onKeyDown={trapFocus}
      style={style}
      inert={hidden}
      aria-hidden={hidden || undefined}
      className={cn(
        'fixed left-0 top-0 z-[62] w-[min(22.5rem,calc(100vw-1.5rem))] tour-glass rounded-2xl p-5 phone:p-4 transition-[transform,opacity] duration-[380ms] ease-[cubic-bezier(.22,1,.36,1)] will-change-transform focus:outline-none motion-reduce:transition-none',
        hidden && 'pointer-events-none opacity-0',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="tour-title" className="font-display text-[1.35rem] leading-tight text-ink">
          {step.title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the tour"
          className="-mr-2 -mt-1.5 grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-ink/5 hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <p id="tour-body" className="mt-1.5 text-sm leading-relaxed text-ink-soft">
        {body}
      </p>

      {last ? (
        <ul className="mt-4 flex flex-col gap-2">
          {FIRST_TASKS.map((task) => {
            const Icon = task.icon
            return (
              <li key={task.to}>
                <button
                  type="button"
                  onClick={() => onTask(task.to)}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl border border-white/70 bg-white/45 px-3 text-left text-sm font-semibold phone:min-h-10 text-ink transition-colors hover:border-brand-btn hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-btn">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className="flex-1 truncate">{task.label}</span>
                  <ArrowRight className="size-4 text-muted" aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <div
          aria-hidden="true"
          className="mt-4 flex gap-1"
        >
          {STEPS.slice(0, -1).map((s, i) => (
            <span
              key={s.title}
              className={cn(
                'h-1 flex-1 rounded-full transition-colors',
                i <= index ? 'bg-brand-btn' : 'bg-white/60',
              )}
            />
          ))}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between gap-2">
        {index > 0 ? (
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back
          </Button>
        ) : (
          <Button variant="ghost" size="sm" onClick={onClose}>
            Skip tour
          </Button>
        )}
        <Button size="sm" onClick={onNext} data-tour-next="">
          {last ? 'Finish' : index === STEPS.length - 2 ? 'Last step' : 'Next'}
          {last ? null : <ArrowRight className="size-4" aria-hidden="true" />}
        </Button>
      </div>
    </div>
  )
}

function Walkthrough({ index }: { index: number }) {
  useScrollLock()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { w: vw, h: vh } = useViewport()
  const mobile = vw < 1024
  const step = STEPS[Math.min(index, STEPS.length - 1)]
  const onPage = pathname.replace(/\/$/, '') === step.route
  const { box, searching } = useTargetBox(index, step.target, onPage)
  const cardRef = useRef<HTMLDivElement>(null)
  const [cardH, setCardH] = useState(220)
  const cardW = Math.min(360, vw - 24)

  useEffect(() => {
    if (!onPage) navigate(step.route)
  }, [onPage, step.route, navigate])

  // Fetch the next screen's code now, so moving there doesn't wait on it.
  const nextRoute = STEPS[index + 1]?.route
  useEffect(() => {
    if (nextRoute) void PRELOAD[nextRoute]?.()
  }, [nextRoute])

  useLayoutEffect(() => {
    const el = cardRef.current
    if (!el) return
    const measure = () => setCardH(el.offsetHeight)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  })

  // Move focus to the card on every step so screen readers announce it.
  useEffect(() => {
    if (!searching) cardRef.current?.focus({ preventScroll: true })
  }, [index, searching])

  const finish = useCallback(
    (to?: string) => {
      endTour()
      if (to) navigate(to)
    },
    [navigate],
  )
  const next = useCallback(() => {
    if (index >= STEPS.length - 1) finish('/app')
    else goToStep(index + 1)
  }, [index, finish])
  const back = useCallback(() => goToStep(Math.max(0, index - 1)), [index])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        finish()
      } else if (event.key === 'ArrowRight') next()
      else if (event.key === 'ArrowLeft' && index > 0) back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, back, finish, index])

  const full = box
    ? {
        top: box.top - PAD,
        left: box.left - PAD,
        width: box.width + PAD * 2,
        height: box.height + PAD * 2,
      }
    : null
  const spot = placeCard(full, { w: cardW, h: cardH }, vw, vh)
  // If the card ended up over the target, show only the part above it.
  const hole =
    full &&
    spot.left < full.left + full.width &&
    spot.left + cardW > full.left &&
    spot.top > full.top &&
    spot.top < full.top + full.height + GAP
      ? { ...full, height: Math.max(40, spot.top - GAP - full.top) }
      : full
  const waiting = searching || !onPage

  return (
    <>
      {/* Blocks the page while the tour runs; the hole is only visual. */}
      <div
        aria-hidden="true"
        className={cn(
          'fixed inset-0 z-[60]',
          // Same dim as the highlight's shadow, so nothing flashes between them.
          hole ? 'bg-transparent' : 'animate-fade bg-[rgb(4_12_9/0.74)]',
        )}
      />
      {hole ? (
        <>
          {/* Dims everything outside the highlighted part. */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed z-[61] rounded-[0.875rem] transition-[top,left,width,height] duration-[380ms] ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none"
            style={{
              ...hole,
              // An even neon haze all round, then a deep dim so it stands out.
              boxShadow: [
                '0 0 6px 0 rgb(52 232 158 / 0.7)',
                '0 0 16px 1px rgb(34 200 120 / 0.35)',
                '0 0 0 9999px rgb(4 12 9 / 0.74)',
              ].join(', '),
            }}
          />
          {/* Wide soft bloom, a tight bright bloom, then the crisp edge. */}
          <div
            aria-hidden="true"
            className="tour-glow tour-glow-soft z-[61]"
            style={{
              top: hole.top - GLOW,
              left: hole.left - GLOW,
              width: hole.width + GLOW * 2,
              height: hole.height + GLOW * 2,
              ...spinSize(hole.width + GLOW * 2, hole.height + GLOW * 2),
            }}
          />
          <div
            aria-hidden="true"
            className="tour-glow tour-glow-near z-[61]"
            style={{
              top: hole.top - NEAR,
              left: hole.left - NEAR,
              width: hole.width + NEAR * 2,
              height: hole.height + NEAR * 2,
              ...spinSize(hole.width + NEAR * 2, hole.height + NEAR * 2),
            }}
          />
          <div
            aria-hidden="true"
            className="tour-glow tour-glow-edge z-[61]"
            style={{ ...hole, ...spinSize(hole.width, hole.height) }}
          />
        </>
      ) : null}
      {/* Stays mounted between steps and glides to the next spot. */}
      <TourCard
        index={index}
        onNext={next}
        onBack={back}
        onClose={() => finish()}
        onTask={(to) => finish(to)}
        style={{ transform: `translate3d(${spot.left}px, ${spot.top}px, 0)` }}
        cardRef={cardRef}
        mobile={mobile}
        hidden={waiting}
      />
    </>
  )
}

function WelcomeDialog({ open }: { open: boolean }) {
  const { state } = useOnboarding()
  const navigate = useNavigate()
  const first = state.account.fullName.trim().split(/\s+/)[0]
  const school = state.account.schoolName.trim() || 'your school'
  const startRef = useRef<HTMLButtonElement>(null)

  const lessons: { icon: ReactNode; text: string }[] = [
    { icon: <Compass className="size-4" />, text: 'Where everything lives' },
    { icon: <Users className="size-4" />, text: 'Bringing in staff and students' },
    { icon: <BookOpen className="size-4" />, text: 'Registers, results and fees' },
  ]

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) endTour()
      }}
    >
      <DialogContent
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          startRef.current?.focus()
        }}
        className="animate-pop left-1/2 top-1/2 w-[min(92vw,26.25rem)] -translate-x-1/2 -translate-y-1/2 overflow-hidden p-0 phone:p-0">
        <div className="flex items-center gap-3 bg-brand-deep px-6 phone:px-4 py-5 phone:py-4 text-white">
          <span className="grid size-11 shrink-0 place-items-center rounded-[0.8125rem] bg-white text-[#0c5b3c]">
            <EduosMark className="size-8" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/70">
              Welcome to EduOS
            </p>
            <p className="truncate font-semibold">{school}</p>
          </div>
        </div>
        <div className="p-6 phone:p-4">
          <DialogTitle className="font-display text-[1.6rem] leading-tight text-ink">
            {first ? `Let's show you around, ${first}` : "Let's show you around"}
          </DialogTitle>
          <DialogDescription className="mt-2 text-sm leading-relaxed text-ink-soft">
            A two-minute tour of the pages you'll use every day. You can leave
            at any time.
          </DialogDescription>
          <ul className="mt-4 flex flex-col gap-2">
            {lessons.map((l) => (
              <li key={l.text} className="flex items-center gap-3 text-sm text-ink">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-btn">
                  {l.icon}
                </span>
                {l.text}
              </li>
            ))}
          </ul>
          <div className="mt-6 phone:mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => endTour()} className="phone:h-10">
              Skip for now
            </Button>
            <Button
              ref={startRef}
              className="phone:h-10"
              onClick={() => {
                navigate('/app')
                startTour()
              }}
            >
              Start the tour
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <p className="mt-4 text-center text-xs text-muted sm:text-right">
            You can take it later from your account menu.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/**
 * The tour that follows onboarding. Lives in the app shell so it can move
 * between pages. New schools are offered it once; anyone can replay it from
 * the account menu.
 */
export function ProductTour() {
  const tour = useTour()
  const { state } = useOnboarding()
  const offered =
    tour?.status === 'welcome' || (tour === null && Boolean(state.completedAt))

  if (tour?.status === 'running') {
    return <Walkthrough index={Math.min(tour.step, STEPS.length - 1)} />
  }
  return <WelcomeDialog open={offered} />
}
