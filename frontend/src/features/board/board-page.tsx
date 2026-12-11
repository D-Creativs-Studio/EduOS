// BoardOS: the full-screen classroom board. It shows a pairing code; once a
// teacher's tablet connects (EduOS → Teaching), the tablet drives the lesson.
// It also works on its own, straight from the board.
import {
  Box,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Trophy,
  Eye,
  EyeOff,
  LineChart,
  Lock,
  LogOut,
  Maximize,
  Minimize,
  Moon,
  PenLine,
  Presentation,
  Sun,
  Timer,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { EduosMark } from '@/components/brand/eduos-mark'
import { cn } from '@/lib/utils'
import { START_STATE, cleanInk, cleanPatch, newCode, openChannel } from './channel'
import type { BoardMessage, BoardState, BoardTool, RemoteMessage } from './channel'
import { GraphCanvas, GraphTool } from './graph'
import type { IncomingFormula } from './graph'
import { createInbox } from './ink'
import { QuizTool } from './quiz-tool'
import { ThreeD } from './three-d'
import type { RevolveSource, SketchSource } from './mech'
import type { IncomingSolid } from './solid-tool'
import { TutorTool } from './tutor-tool'
import { marksFrom, plotsFrom } from './plots'
import { LESSONS, findLesson } from './lessons'
import type { Lesson, Slide } from './lessons'
import { Whiteboard } from './whiteboard'
import { Area } from './board-ui'
import { lockBoard, setBoardTheme, themeClass, useBoardTheme } from './board-theme'

const SAVE_KEY = 'eduos.board'

interface Saved {
  code: string
  teacher: string | null
  state: BoardState
}

function loadSaved(): Saved {
  try {
    const raw = sessionStorage.getItem(SAVE_KEY)
    if (raw) {
      const s = JSON.parse(raw) as Saved
      if (/^\d{6}$/.test(s.code) && s.state) {
        return { code: s.code, teacher: s.teacher ?? null, state: { ...START_STATE, ...s.state, timer: null } }
      }
    }
  } catch {
    // Start fresh.
  }
  return { code: newCode(), teacher: null, state: START_STATE }
}

function useNow(ms: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(id)
  }, [ms])
  return now
}

/** Text from the tablet: no control characters or angle brackets, kept short. */
const clean = (s: unknown, max: number) =>
  typeof s === 'string'
    ? [...s]
        .filter((c) => c >= ' ' && c !== '<' && c !== '>')
        .join('')
        .trim()
        .slice(0, max)
    : ''

export function BoardPage() {
  const look = useBoardTheme()
  const [saved] = useState(loadSaved)
  const [code, setCode] = useState(saved.code)
  /** Who is connected: a teacher's name, '' for "no tablet", null when waiting. */
  const [teacher, setTeacher] = useState<string | null>(saved.teacher)
  const [state, setState] = useState<BoardState>(saved.state)
  const [inbox] = useState(createInbox)
  const [formula, setFormula] = useState<IncomingFormula | null>(null)
  const [solidIn, setSolidIn] = useState<IncomingSolid | null>(null)
  const [revolveIn, setRevolveIn] = useState<RevolveSource | null>(null)
  const [sketchIn, setSketchIn] = useState<SketchSource | null>(null)
  const [pick, setPick] = useState<{ names: string[]; chosen: string; at: number } | null>(null)
  const [full, setFull] = useState(false)

  const channel = useRef<BroadcastChannel | null>(null)
  const codeRef = useRef(code)
  const stateRef = useRef(state)
  const pickTimer = useRef(0)

  const lesson = findLesson(state.lessonId)

  function post(msg: BoardMessage) {
    channel.current?.postMessage(msg)
  }

  /** Change the board and tell the tablet. */
  function update(patch: Partial<BoardState>) {
    const next = { ...stateRef.current, ...patch }
    stateRef.current = next
    setState(next)
    post({ type: 'state', code: codeRef.current, state: next })
  }

  function reset() {
    const fresh = newCode()
    codeRef.current = fresh
    stateRef.current = START_STATE
    setCode(fresh)
    setState(START_STATE)
    setTeacher(null)
    setPick(null)
  }

  useEffect(() => {
    const ch = openChannel<RemoteMessage>((msg) => {
      if (msg.code !== codeRef.current) return
      const slides = findLesson(stateRef.current.lessonId)?.slides.length ?? 1
      switch (msg.type) {
        case 'hello': {
          const next = findLesson(msg.lessonId)
          if (!next) return
          const same = stateRef.current.lessonId === next.id
          const state = same ? stateRef.current : { ...START_STATE, lessonId: next.id }
          stateRef.current = state
          setState(state)
          setTeacher(clean(msg.teacher, 40) || 'Teacher')
          ch?.postMessage({ type: 'paired', code: codeRef.current, state } satisfies BoardMessage)
          return
        }
        case 'set': {
          const next = { ...stateRef.current, ...cleanPatch(msg.patch ?? {}, slides) }
          stateRef.current = next
          setState(next)
          ch?.postMessage({ type: 'state', code: codeRef.current, state: next } satisfies BoardMessage)
          return
        }
        case 'pick': {
          const names = Array.isArray(msg.names) ? msg.names.map((n) => clean(n, 40)).filter(Boolean).slice(0, 80) : []
          const chosen = clean(msg.chosen, 40)
          if (!chosen || !names.includes(chosen)) return
          setPick({ names, chosen, at: Date.now() })
          window.clearTimeout(pickTimer.current)
          pickTimer.current = window.setTimeout(() => setPick(null), 9000)
          return
        }
        case 'clear':
          inbox.emit({ type: 'clear' })
          return
        case 'ink': {
          const stroke = cleanInk(msg)
          if (!stroke) return
          // Writing on the tablet brings up the drawing board.
          if (stateRef.current.tool !== 'draw') {
            const next = { ...stateRef.current, tool: 'draw' as const }
            stateRef.current = next
            setState(next)
            ch?.postMessage({ type: 'state', code: codeRef.current, state: next } satisfies BoardMessage)
          }
          inbox.emit(stroke)
          return
        }
        case 'bye': {
          const fresh = newCode()
          codeRef.current = fresh
          stateRef.current = START_STATE
          setCode(fresh)
          setState(START_STATE)
          setTeacher(null)
          setPick(null)
          return
        }
      }
    })
    channel.current = ch
    const closing = () => ch?.postMessage({ type: 'closed', code: codeRef.current } satisfies BoardMessage)
    window.addEventListener('pagehide', closing)
    return () => {
      window.removeEventListener('pagehide', closing)
      ch?.close()
      channel.current = null
    }
  }, [inbox])

  // Survive a refresh: same code, same lesson and slide.
  useEffect(() => {
    try {
      sessionStorage.setItem(SAVE_KEY, JSON.stringify({ code, teacher, state } satisfies Saved))
    } catch {
      // Not saved; fine for a demo.
    }
  }, [code, teacher, state])

  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    const previous = document.title
    document.title = 'BoardOS · EduOS'
    return () => {
      document.title = previous
    }
  }, [])

  function toggleFull() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void document.documentElement.requestFullscreen?.().catch(() => {})
  }

  if (teacher === null) {
    return (
      <Pairing
        code={code}
        onStart={(lessonId) => {
          stateRef.current = { ...START_STATE, lessonId, tool: lessonId ? 'lesson' : 'draw' }
          setState(stateRef.current)
          setTeacher('')
        }}
      />
    )
  }

  const slide = lesson?.slides[state.slide]
  // The graph tool reloads when the lesson moves to a slide with its own graph.
  let graphSlide = -1
  if (lesson) for (let i = state.slide; i >= 0; i--) if (lesson.slides[i].graph) { graphSlide = i; break }
  const graphSource = graphSlide >= 0 ? lesson?.slides[graphSlide] : undefined

  return (
    <div className={cn('board-root fixed inset-0 flex flex-col bg-b-app text-b-ink', themeClass(look))}>
      {/* Top bar: name, the workspaces (one per tool), then what's going on. */}
      <header className="flex h-14 shrink-0 items-center gap-3 bg-b-bar pl-3 pr-2">
        <div className="flex shrink-0 items-center gap-2 pr-1">
          <EduosMark className="size-7 text-b-hi" />
          <span className="font-display text-[1.375rem] leading-none">
            Board<span className="text-b-hi">OS</span>
          </span>
        </div>
        <nav aria-label="Board tools" className="flex h-full items-end gap-0.5 self-stretch pt-2">
          {WORKSPACES.map((w) => (
            <DockTab key={w.tool} icon={w.icon} label={w.label} tool={w.tool} state={state} onPick={(tool) => update({ tool })} />
          ))}
        </nav>
        <p className="ml-2 min-w-0 flex-1 truncate text-sm text-b-ink/55">
          {lesson ? (
            <>
              <b className="font-semibold text-b-ink/85">{lesson.cls}</b> · {lesson.subject} · {lesson.topic}
            </>
          ) : (
            'Free board'
          )}
        </p>
        {state.timer ? <TimerBadge timer={state.timer} onStop={() => update({ timer: null })} /> : null}
        <Clock className="px-2 text-base text-b-ink/70" />
      </header>

      <main className="relative min-h-0 flex-1 p-1">
        <div className={cn('h-full', state.tool !== 'lesson' && 'hidden')}>
          {lesson && slide ? (
            <LessonView lesson={lesson} slide={slide} index={state.slide} reveal={state.reveal} onReveal={() => update({ reveal: !state.reveal })} />
          ) : (
            <Area className="h-full" icon={<Presentation className="size-4" />} title="Lesson" bodyClassName="grid place-items-center text-center">
              <div>
                <p className="font-display text-3xl text-b-ink/50">No lesson loaded</p>
                <p className="mt-2 text-lg text-b-ink/40">Use Draw or Graph above, or connect a tablet to load notes.</p>
              </div>
            </Area>
          )}
        </div>
        <div className={cn('h-full', state.tool !== 'draw' && 'hidden')}>
          <Whiteboard
            hint={slide?.sketch}
            inbox={inbox}
            onFormula={(text) => {
              setFormula({ id: Date.now(), text })
              update({ tool: 'graph' })
            }}
            onSolid={(s) => {
              setSolidIn({ id: Date.now(), ...s })
              update({ tool: 'solid' })
            }}
            onPart={(s) => {
              setSketchIn({ id: Date.now(), ...s })
              update({ tool: 'solid' })
            }}
          />
        </div>
        {/* Kept open when hidden, so graphs, solids and a running quiz survive a tool switch. */}
        <div className={cn('h-full', state.tool !== 'graph' && 'hidden')}>
          <GraphTool
            key={`${lesson?.id}-${graphSlide}`}
            lessonGraph={graphSource?.graph}
            lessonMarks={graphSource?.marks}
            incoming={formula}
            onRevolve={(r) => {
              setRevolveIn({ id: Date.now(), ...r })
              update({ tool: 'solid' })
            }}
          />
        </div>
        <div className={cn('h-full', state.tool !== 'solid' && 'hidden')}>
          <ThreeD incoming={solidIn} incomingPart={revolveIn} incomingSketch={sketchIn} active={state.tool === 'solid'} />
        </div>
        <div className={cn('h-full', state.tool !== 'quiz' && 'hidden')}>
          <QuizTool lesson={lesson} />
        </div>
        {state.tool === 'tutor' ? (
          <div className="h-full">
            <TutorTool />
          </div>
        ) : null}

        {pick ? <PickOverlay key={pick.at} names={pick.names} chosen={pick.chosen} onClose={() => setPick(null)} /> : null}
      </main>

      {/* Status bar: slides on the left, timers and the screen on the right. */}
      <footer className="flex h-12 shrink-0 items-center gap-2 bg-b-bar px-2 text-sm">
        {lesson ? (
          <div className="flex items-center gap-0.5">
            <DockButton label="Previous slide" disabled={state.slide === 0} onClick={() => update({ slide: state.slide - 1, reveal: false, tool: 'lesson' })}>
              <ChevronLeft className="size-5" />
            </DockButton>
            <span className="min-w-24 text-center text-b-ink/70 tabular-nums">
              Slide <b className="font-semibold text-b-ink">{state.slide + 1}</b> of {lesson.slides.length}
            </span>
            <DockButton
              label="Next slide"
              disabled={state.slide >= lesson.slides.length - 1}
              onClick={() => update({ slide: state.slide + 1, reveal: false, tool: 'lesson' })}
            >
              <ChevronRight className="size-5" />
            </DockButton>
          </div>
        ) : (
          <span className="px-2 text-b-ink/45">No lesson loaded</span>
        )}
        <span className="mx-1 h-6 w-px bg-b-ink/10" />
        <span
          className={cn(
            'flex items-center gap-2 rounded-md px-2.5 py-1.5 font-semibold',
            teacher ? 'text-b-good' : 'text-b-ink/50',
          )}
        >
          <span className={cn('size-2 rounded-full', teacher ? 'bg-[#4ade80]' : 'bg-b-ink/35')} />
          {teacher ? `${teacher}’s tablet` : 'No tablet'}
        </span>

        <div className="ml-auto flex items-center gap-0.5">
          <span className="px-2 text-b-ink/45">Timer</span>
          {[1, 3, 5].map((min) => (
            <button
              key={min}
              type="button"
              onClick={() => update({ timer: { endsAt: Date.now() + min * 60_000, total: min * 60 } })}
              aria-label={`${min} minute timer`}
              title={`${min} minute timer`}
              className="flex h-9 items-center gap-1.5 rounded-md px-2.5 font-semibold text-b-ink/75 hover:bg-b-ink/10 hover:text-b-ink"
            >
              <Timer className="size-4" /> {min}m
            </button>
          ))}
          <span className="mx-1 h-6 w-px bg-b-ink/10" />
          <DockButton label={look === 'dark' ? 'Light board' : 'Dark board'} onClick={() => setBoardTheme(look === 'dark' ? 'light' : 'dark')}>
            {look === 'dark' ? <Sun className="size-4.5" /> : <Moon className="size-4.5" />}
          </DockButton>
          <DockButton label="Lock the board" onClick={() => void lockBoard()}>
            <Lock className="size-4.5" />
          </DockButton>
          <DockButton label={full ? 'Leave full screen' : 'Full screen'} onClick={toggleFull}>
            {full ? <Minimize className="size-4.5" /> : <Maximize className="size-4.5" />}
          </DockButton>
          <DockButton
            label="End the lesson"
            onClick={() => {
              post({ type: 'closed', code: codeRef.current })
              reset()
            }}
          >
            <LogOut className="size-4.5" />
          </DockButton>
        </div>
      </footer>
    </div>
  )
}

function Clock({ className }: { className?: string }) {
  const now = useNow(5000)
  return (
    <span className={cn('font-mono tabular-nums', className)}>
      {new Date(now).toLocaleTimeString('en-NG', { hour: 'numeric', minute: '2-digit' })}
    </span>
  )
}

/* ---------- Pairing ---------- */

function Pairing({ code, onStart }: { code: string; onStart: (lessonId: string | null) => void }) {
  const look = useBoardTheme()
  const steps = [
    <>On your tablet, open EduOS and go to <b className="text-b-ink">Teaching</b>.</>,
    <>Tap <b className="text-b-ink">Connect to BoardOS</b> and type the code.</>,
    <>Your lesson opens here, and your tablet becomes the remote.</>,
  ]
  return (
    // Fills the whole board: classroom screens are wide, so nothing sits in a narrow column.
    <div className={cn('board-root fixed inset-0 flex flex-col overflow-y-auto bg-b-app text-b-ink lg:overflow-hidden', themeClass(look))}>
      <header className="flex shrink-0 items-center justify-between border-b border-b-ink/10 px-[clamp(1.5rem,3vw,3.5rem)] py-5">
        <div className="flex items-center gap-3">
          <EduosMark className="size-10 text-b-hi" />
          <span className="font-display text-[1.75rem] leading-none">
            Board<span className="text-b-hi">OS</span>
          </span>
        </div>
        <Clock className="text-xl text-b-ink/70" />
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,30%)]">
        {/* The code, as big as the screen allows, on graph paper. */}
        <section
          className="relative flex min-h-0 flex-col justify-between gap-10 px-[clamp(1.5rem,4vw,5rem)] py-[clamp(1.5rem,5vh,4rem)]"
          style={{
            backgroundImage:
              'linear-gradient(rgb(var(--b-ink-rgb) / 0.035) 1px, transparent 1px), linear-gradient(90deg, rgb(var(--b-ink-rgb) / 0.035) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
        >
          <div>
            <p className="text-[clamp(1rem,1.4vw,1.375rem)] font-semibold text-b-hi">Connect a teacher’s tablet</p>
            <h1 className="mt-3 font-display text-[clamp(2.5rem,4.4vw,4.75rem)] leading-[1.05]">
              Type this code in EduOS
            </h1>
          </div>

          <p
            className="font-mono text-[clamp(5rem,12vw,13rem)] font-bold leading-none tracking-[0.08em] tabular-nums"
            aria-label={`Pairing code ${code.split('').join(' ')}`}
          >
            {code.slice(0, 3)}
            <span className="inline-block w-[0.5em]" />
            {code.slice(3)}
          </p>

          <div>
            <ol className="grid gap-2.5 xl:grid-cols-3 xl:gap-3">
              {steps.map((step, i) => (
                <li key={i} className="flex items-center gap-3 rounded-lg border border-b-ink/10 bg-b-app/80 px-4 py-3 xl:items-start xl:py-4 text-[clamp(1rem,1.15vw,1.1875rem)] leading-snug text-b-ink/75 backdrop-blur">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-b-hi text-sm font-bold text-b-on-hi">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-b-ink/45">
              Demo: open EduOS Teaching in another tab of this browser to act as the tablet.
            </p>
          </div>
        </section>

        {/* Starting without a tablet: today's lessons, or a blank board. */}
        <aside className="flex min-h-0 flex-col border-t border-b-ink/10 bg-b-ink/[0.03] px-[clamp(1.25rem,2vw,2.25rem)] py-[clamp(1.5rem,5vh,4rem)] lg:border-l lg:border-t-0">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-b-ink/50">Or start without a tablet</p>
          <h2 className="mt-2 font-display text-[clamp(1.5rem,2vw,2.125rem)] leading-tight">Today’s lessons</h2>
          <ul className="mt-5 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto">
            {LESSONS.map((l) => (
              <li key={l.id}>
                <button
                  type="button"
                  onClick={() => onStart(l.id)}
                  className="group flex w-full items-center gap-4 rounded-lg border border-b-ink/10 px-4 py-4 text-left transition-colors hover:border-b-hi/60 hover:bg-b-ink/[0.05]"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-md bg-b-ink/[0.07] text-b-hi">
                    <Presentation className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-b-ink/55">
                      {l.cls} · {l.time}
                    </span>
                    <span className="mt-0.5 block text-[1.0625rem] font-semibold leading-snug">{l.topic}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-b-ink/30 transition-colors group-hover:text-b-hi" />
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => onStart(null)}
            className="mt-4 flex w-full items-center gap-4 rounded-lg border border-dashed border-b-ink/20 px-4 py-4 text-left text-b-ink/80 hover:bg-b-ink/[0.05]"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-md bg-b-ink/[0.07]">
              <PenLine className="size-5" />
            </span>
            <span>
              <span className="block font-semibold">Just the board</span>
              <span className="block text-sm text-b-ink/55">Draw, graph, 3D, tutors and quizzes</span>
            </span>
          </button>
        </aside>
      </div>
    </div>
  )
}

const WORKSPACES: { tool: BoardTool; label: string; icon: ReactNode }[] = [
  { tool: 'lesson', label: 'Lesson', icon: <Presentation className="size-4" /> },
  { tool: 'draw', label: 'Draw', icon: <PenLine className="size-4" /> },
  { tool: 'graph', label: 'Graph', icon: <LineChart className="size-4" /> },
  { tool: 'solid', label: '3D', icon: <Box className="size-4" /> },
  { tool: 'tutor', label: 'Tutors', icon: <GraduationCap className="size-4" /> },
  { tool: 'quiz', label: 'Quiz', icon: <Trophy className="size-4" /> },
]

/* ---------- Lesson ---------- */

function LessonView({
  lesson,
  slide,
  index,
  reveal,
  onReveal,
}: {
  lesson: Lesson
  slide: Slide
  index: number
  reveal: boolean
  onReveal: () => void
}) {
  // Built once per slide, so the curves draw in once rather than on every render.
  const graph = useMemo(() => (slide.graph ? plotsFrom(slide.graph) : null), [slide])
  const marks = useMemo(() => marksFrom(slide.marks), [slide])
  return (
    <div key={`${lesson.id}-${index}`} className="animate-fade flex h-full gap-1 overflow-hidden">
      <Area
        className="flex-1"
        icon={<Presentation className="size-4" />}
        title={`${lesson.topic} · slide ${index + 1} of ${lesson.slides.length}`}
        bodyClassName="overflow-y-auto px-[clamp(1.5rem,3vw,3.5rem)] py-[clamp(1.25rem,4vh,3rem)]"
      >
        <h1 className="font-display text-[3.25rem] leading-[1.1]">{slide.title}</h1>
        <ul className="mt-8 flex flex-col gap-5">
          {slide.points.map((p, i) => (
            <li key={i} className="flex gap-4 text-[1.75rem] leading-snug text-b-ink/90">
              <span className="mt-[0.55em] size-3 shrink-0 rounded-full bg-b-hi" />
              {p}
            </li>
          ))}
        </ul>
        {slide.question ? (
          <div className="mt-10 rounded-lg border border-b-ink/12 bg-b-ink/[0.05] p-6">
            <div className="flex items-start justify-between gap-4">
              <p className="text-[1.625rem] font-semibold leading-snug">{slide.question}</p>
              <button
                type="button"
                onClick={onReveal}
                className="flex h-11 shrink-0 items-center gap-2 rounded-md border border-b-ink/15 px-3.5 text-sm font-semibold text-b-ink/80 hover:bg-b-ink/10"
              >
                {reveal ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
                {reveal ? 'Hide answer' : 'Show answer'}
              </button>
            </div>
            {reveal ? (
              <p className="animate-rise mt-4 text-[1.625rem] font-bold text-b-good">{slide.answer}</p>
            ) : null}
          </div>
        ) : null}
      </Area>
      {graph ? (
        <Area className="w-[44%] shrink-0" icon={<LineChart className="size-4" />} title="Graph for this slide">
          <GraphCanvas plots={graph} marks={marks} className="absolute inset-0" />
          <div className="absolute left-3 top-3 flex flex-col gap-1 rounded-md bg-b-shade/40 px-3 py-2">
            {graph.map((g) => (
              <span key={g.id} className="flex items-center gap-2 font-serif text-lg italic">
                <span className="h-1 w-5 rounded-full" style={{ background: g.colour }} />
                {g.label}
              </span>
            ))}
          </div>
        </Area>
      ) : null}
    </div>
  )
}

/* ---------- Timer and student picker ---------- */

/** The class timer, in the top bar where it never covers the board. */
function TimerBadge({ timer, onStop }: { timer: { endsAt: number; total: number }; onStop: () => void }) {
  const now = useNow(250)
  const left = Math.max(0, Math.ceil((timer.endsAt - now) / 1000))
  const done = left === 0
  const r = 15
  const c = 2 * Math.PI * r
  return (
    <div
      role="timer"
      aria-live={done ? 'assertive' : 'off'}
      className={cn(
        'flex h-10 items-center gap-2 rounded-md border pl-1.5 pr-0.5',
        done ? 'animate-pulse border-[#f87171] bg-b-bad/25' : 'border-b-ink/10 bg-b-side',
      )}
    >
      <svg width={36} height={36} viewBox="0 0 36 36" aria-hidden="true">
        <circle cx={18} cy={18} r={r} fill="none" stroke="rgb(var(--b-ink-rgb) / 0.15)" strokeWidth={4} />
        <circle
          cx={18}
          cy={18}
          r={r}
          fill="none"
          stroke={done ? '#f87171' : 'var(--b-hi)'}
          strokeWidth={4}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - left / timer.total)}
          transform="rotate(-90 18 18)"
          style={{ transition: 'stroke-dashoffset 0.25s linear' }}
        />
      </svg>
      <span className="font-mono text-2xl font-bold tabular-nums">
        {done ? 'Time’s up!' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
      </span>
      <button type="button" aria-label="Stop the timer" onClick={onStop} className="grid size-9 place-items-center rounded-lg text-b-ink/60 hover:bg-b-ink/10 hover:text-b-ink">
        <X className="size-4.5" />
      </button>
    </div>
  )
}

function PickOverlay({ names, chosen, onClose }: { names: string[]; chosen: string; onClose: () => void }) {
  const [tick, setTick] = useState(0)
  const [landed, setLanded] = useState(false)
  useEffect(() => {
    const spin = window.setInterval(() => setTick((t) => t + 1), 85)
    const stop = window.setTimeout(() => {
      window.clearInterval(spin)
      setLanded(true)
    }, 1700)
    return () => {
      window.clearInterval(spin)
      window.clearTimeout(stop)
    }
  }, [])
  const shown = landed ? chosen : names[(tick * 7) % names.length]
  return (
    <div className="animate-fade absolute inset-0 z-30 grid place-items-center bg-b-shade/55 backdrop-blur-sm" onClick={onClose}>
      <div className="animate-pop rounded-[2rem] border border-b-ink/15 bg-b-side px-16 py-12 text-center shadow-2xl">
        <p className="text-lg font-semibold text-b-hi">{landed ? 'Your turn!' : 'Picking a student…'}</p>
        <p className={cn('mt-4 font-display text-6xl', landed ? 'text-b-ink' : 'text-b-ink/60')}>{shown}</p>
      </div>
    </div>
  )
}

/* ---------- Dock ---------- */

function DockTab({
  icon,
  label,
  tool,
  state,
  onPick,
}: {
  icon: ReactNode
  label: string
  tool: BoardTool
  state: BoardState
  onPick: (tool: BoardTool) => void
}) {
  const active = state.tool === tool
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onPick(tool)}
      className={cn(
        // Workspace tabs: the open one joins the area below it.
        'flex h-full items-center gap-2 rounded-t-md px-3.5 text-[0.9375rem] font-semibold',
        active ? 'bg-b-app text-b-ink shadow-[inset_0_2px_0_var(--b-hi)]' : 'text-b-ink/60 hover:bg-b-ink/[0.06] hover:text-b-ink',
      )}
    >
      {icon}
      {label}
    </button>
  )
}

function DockButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-md text-b-ink/75 hover:bg-b-ink/10 hover:text-b-ink disabled:opacity-30"
    >
      {children}
    </button>
  )
}
