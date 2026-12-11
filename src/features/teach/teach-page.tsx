// Teaching: today's lessons, lesson notes and the BoardOS remote. A teacher
// connects their tablet to the classroom board with the code it shows, then
// moves slides, reveals answers, runs a timer and picks students from here.
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GraduationCap,
  LineChart,
  MonitorUp,
  PenLine,
  Presentation,
  Shuffle,
  Timer,
  Trash2,
  Trophy,
  Unplug,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { Card, CardHeader, Pill } from '@/components/app/kit'
import { Button } from '@/components/ui/button'
import { useRoster } from '@/features/classes/roster'
import { cn } from '@/lib/utils'
import { openChannel } from '@/features/board/channel'
import type { BoardMessage, BoardState, BoardTool, RemoteMessage } from '@/features/board/channel'
import { LESSONS, TEACHER, TIMETABLE, findLesson } from '@/features/board/lessons'
import { getSession } from '@/lib/session'
import { WritingPad } from './writing-pad'

const SAVE_KEY = 'eduos.remote'

function loadSaved(): { code: string; lessonId: string } | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SAVE_KEY) ?? 'null') as { code?: string; lessonId?: string } | null
    if (s && typeof s.code === 'string' && /^\d{6}$/.test(s.code) && findLesson(s.lessonId)) {
      return { code: s.code, lessonId: s.lessonId as string }
    }
  } catch {
    // Nothing saved.
  }
  return null
}

function save(value: { code: string; lessonId: string } | null) {
  try {
    if (value) sessionStorage.setItem(SAVE_KEY, JSON.stringify(value))
    else sessionStorage.removeItem(SAVE_KEY)
  } catch {
    // Kept for this page only.
  }
}

function openBoard() {
  window.open('/board', 'eduos-boardos', 'noopener')
}

/** The signed-in teacher, or the sample teacher when an admin opens this page. */
function myName() {
  const s = getSession()
  return s.role === 'teacher' && s.name ? s.name : TEACHER
}

export function TeachPage() {
  const [saved] = useState(loadSaved)
  const [lessonId, setLessonId] = useState(saved?.lessonId ?? LESSONS[0].id)
  const [preview, setPreview] = useState(0)
  const [codeInput, setCodeInput] = useState('')
  const [linked, setLinked] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [board, setBoard] = useState<BoardState | null>(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<string | null>(null)

  const channel = useRef<BroadcastChannel | null>(null)
  const pending = useRef<string | null>(null)
  const linkedRef = useRef<string | null>(null)
  const lessonRef = useRef(lessonId)
  const waitTimer = useRef(0)

  const roster = useRoster()
  const lesson = findLesson(lessonId) ?? LESSONS[0]
  const slideIndex = linked && board ? board.slide : preview
  const slide = lesson.slides[Math.min(slideIndex, lesson.slides.length - 1)]

  function post(msg: RemoteMessage) {
    channel.current?.postMessage(msg)
  }

  function hello(code: string, id: string) {
    post({ type: 'hello', code, teacher: myName(), lessonId: id })
  }

  useEffect(() => {
    const ch = openChannel<BoardMessage>((msg) => {
      if (msg.type === 'paired' && (msg.code === pending.current || msg.code === linkedRef.current)) {
        window.clearTimeout(waitTimer.current)
        pending.current = null
        linkedRef.current = msg.code
        setLinked(msg.code)
        setConnecting(false)
        setBoard(msg.state)
        setError('')
        setCodeInput('')
        save({ code: msg.code, lessonId: lessonRef.current })
        return
      }
      if (msg.code !== linkedRef.current) return
      if (msg.type === 'state') setBoard(msg.state)
      if (msg.type === 'closed') {
        linkedRef.current = null
        setLinked(null)
        setBoard(null)
        setError('The board ended the lesson or was closed.')
        save(null)
      }
    })
    channel.current = ch
    // Coming back to this page: reconnect quietly to the same board.
    const last = loadSaved()
    if (ch && last) {
      pending.current = last.code
      ch.postMessage({ type: 'hello', code: last.code, teacher: myName(), lessonId: last.lessonId } satisfies RemoteMessage)
      waitTimer.current = window.setTimeout(() => {
        if (pending.current === last.code) {
          pending.current = null
          save(null)
        }
      }, 2000)
    }
    return () => {
      window.clearTimeout(waitTimer.current)
      ch?.close()
      channel.current = null
    }
  }, [])

  function connect(e: FormEvent) {
    e.preventDefault()
    const code = codeInput.replace(/\D/g, '')
    if (code.length !== 6) {
      setError('The code on the board has 6 digits.')
      return
    }
    if (!channel.current) {
      setError('This browser can’t connect to BoardOS. Try Chrome or Edge.')
      return
    }
    setError('')
    setConnecting(true)
    pending.current = code
    hello(code, lessonId)
    window.clearTimeout(waitTimer.current)
    waitTimer.current = window.setTimeout(() => {
      if (pending.current !== code) return
      pending.current = null
      setConnecting(false)
      setError('No board answered that code. Check the code on the board, and that BoardOS is open in this browser.')
    }, 2500)
  }

  function disconnect() {
    if (linkedRef.current) post({ type: 'bye', code: linkedRef.current })
    linkedRef.current = null
    setLinked(null)
    setBoard(null)
    setPicked(null)
    save(null)
  }

  function send(patch: Partial<BoardState>) {
    if (!linkedRef.current) return
    post({ type: 'set', code: linkedRef.current, patch })
    setBoard((b) => (b ? { ...b, ...patch } : b))
  }

  function chooseLesson(id: string) {
    setLessonId(id)
    lessonRef.current = id
    setPreview(0)
    setPicked(null)
    if (linkedRef.current) {
      hello(linkedRef.current, id)
      save({ code: linkedRef.current, lessonId: id })
    }
  }

  function goTo(i: number) {
    if (linked) send({ slide: i, reveal: false, tool: 'lesson' })
    else setPreview(i)
  }

  function pickStudent() {
    const names = roster.filter((p) => p.cls === lesson.cls).map((p) => p.name)
    if (!names.length || !linkedRef.current) return
    const n = new Uint32Array(1)
    crypto.getRandomValues(n)
    const chosen = names[n[0] % names.length]
    post({ type: 'pick', code: linkedRef.current, names, chosen })
    setPicked(chosen)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid items-start gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
        <Card className="lg:sticky lg:top-24">
          <CardHeader title="Today" />
          <ol className="flex flex-col gap-1">
            {TIMETABLE.map((p) => {
              const active = p.lessonId === lessonId
              return (
                <li key={p.period}>
                  {p.lessonId ? (
                    <button
                      type="button"
                      onClick={() => chooseLesson(p.lessonId as string)}
                      aria-current={active || undefined}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-canvas',
                        active && 'bg-brand-soft hover:bg-brand-soft',
                      )}
                    >
                      <Period n={p.period} active={active} />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-ink">
                          {p.cls} · {p.subject}
                        </span>
                        <span className="block text-[0.8125rem] text-muted">{p.time}</span>
                        <span className="mt-0.5 block truncate text-[0.8125rem] text-ink-soft">
                          {findLesson(p.lessonId)?.topic}
                        </span>
                      </span>
                    </button>
                  ) : (
                    <div className="flex items-start gap-3 px-3 py-2.5 opacity-70">
                      <Period n={p.period} />
                      <span>
                        <span className="block text-sm font-semibold text-ink-soft">
                          {p.cls ? `${p.cls} · ${p.subject}` : p.subject}
                        </span>
                        <span className="block text-[0.8125rem] text-muted">
                          {p.time}
                          {p.note ? ` · ${p.note}` : ''}
                        </span>
                      </span>
                    </div>
                  )}
                </li>
              )
            })}
          </ol>
        </Card>

        <div className="flex min-w-0 flex-col gap-6">
          <BoardCard
            linked={linked}
            connecting={connecting}
            error={error}
            codeInput={codeInput}
            onCode={(v) => {
              setCodeInput(v.replace(/\D/g, '').slice(0, 6))
              setError('')
            }}
            onConnect={connect}
            onDisconnect={disconnect}
          >
            {linked && board ? (
              <Remote
                board={board}
                slides={lesson.slides.length}
                hasQuestion={Boolean(slide.question)}
                picked={picked}
                classSize={roster.filter((p) => p.cls === lesson.cls).length}
                cls={lesson.cls}
                onSend={send}
                onPick={pickStudent}
                onClear={() => linkedRef.current && post({ type: 'clear', code: linkedRef.current })}
              />
            ) : null}
            {linked && board ? (
              <section aria-label="Write on the board" className="mt-6 border-t border-line pt-5">
                <p className="mb-3 text-xs font-bold uppercase tracking-wide text-muted">Write on the board</p>
                <WritingPad
                  onStroke={(stroke) => linkedRef.current && post({ type: 'ink', code: linkedRef.current, ...stroke })}
                  onClear={() => linkedRef.current && post({ type: 'clear', code: linkedRef.current })}
                />
              </section>
            ) : null}
          </BoardCard>

          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm text-muted">
                  {lesson.cls} · {lesson.subject} · {lesson.time}
                </p>
                <h2 className="mt-1 font-display text-2xl text-ink">{lesson.topic}</h2>
              </div>
              <Pill tone="brand">{lesson.slides.length} slides</Pill>
            </div>

            <div className="mt-5 grid gap-5 xl:grid-cols-[15rem_minmax(0,1fr)]">
              <ol className="flex flex-col gap-1 max-xl:flex-row max-xl:overflow-x-auto max-xl:pb-1">
                {lesson.slides.map((s, i) => (
                  <li key={i} className="max-xl:shrink-0">
                    <button
                      type="button"
                      onClick={() => goTo(i)}
                      aria-current={i === slideIndex || undefined}
                      className={cn(
                        'flex w-full items-center gap-2.5 rounded-xl border border-transparent px-3 py-2 text-left text-sm hover:bg-canvas max-xl:max-w-56',
                        i === slideIndex && 'border-line bg-canvas font-semibold',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-6 shrink-0 place-items-center rounded-md bg-line-soft text-xs font-bold text-ink-soft',
                          i === slideIndex && 'bg-brand-btn text-white',
                        )}
                      >
                        {i + 1}
                      </span>
                      <span className="min-w-0 truncate text-ink">{s.title}</span>
                    </button>
                  </li>
                ))}
              </ol>

              <div className="min-w-0 rounded-2xl border border-line bg-canvas p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-muted">
                  {linked ? 'On the board now' : 'Preview'} · slide {slideIndex + 1}
                </p>
                <h3 className="mt-1.5 font-display text-xl text-ink">{slide.title}</h3>
                <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-[0.9375rem] text-ink-soft marker:text-brand-btn">
                  {slide.points.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
                {slide.question ? (
                  <div className="mt-4 rounded-xl border border-line bg-surface p-3.5 text-sm">
                    <p className="font-semibold text-ink">{slide.question}</p>
                    <p className="mt-1.5 text-muted">
                      Answer (only you see this until you show it): <b className="text-ink">{slide.answer}</b>
                    </p>
                  </div>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {slide.graph ? (
                    <Pill tone="grey">
                      <LineChart className="size-3.5" /> Graph: {slide.graph.join(', ')}
                    </Pill>
                  ) : null}
                  {slide.sketch ? (
                    <Pill tone="grey">
                      <PenLine className="size-3.5" /> {slide.sketch}
                    </Pill>
                  ) : null}
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}

function Period({ n, active }: { n: number; active?: boolean }) {
  return (
    <span
      className={cn(
        'mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-line-soft text-xs font-bold text-ink-soft',
        active && 'bg-brand-btn text-white',
      )}
    >
      {n}
    </span>
  )
}

/* ---------- BoardOS connection ---------- */

function BoardCard({
  linked,
  connecting,
  error,
  codeInput,
  onCode,
  onConnect,
  onDisconnect,
  children,
}: {
  linked: string | null
  connecting: boolean
  error: string
  codeInput: string
  onCode: (v: string) => void
  onConnect: (e: FormEvent) => void
  onDisconnect: () => void
  children: ReactNode
}) {
  return (
    <Card data-tour="page-actions" className="overflow-hidden p-0 phone:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0e1d17] px-6 py-4 text-white">
        <div>
          <p className="font-display text-[1.375rem] leading-tight">
            Board<span className="text-[#facc15]">OS</span>
          </p>
          <p className="text-sm text-white/65">
            {linked
              ? `Connected to the board (code ${linked.slice(0, 3)} ${linked.slice(3)}). Your tablet is the remote.`
              : 'Put your lesson on the classroom board and control it from here.'}
          </p>
        </div>
        {linked ? (
          <button
            type="button"
            onClick={onDisconnect}
            className="flex h-10 items-center gap-2 rounded-xl border border-white/20 px-3.5 text-sm font-semibold hover:bg-white/10"
          >
            <Unplug className="size-4" /> Disconnect
          </button>
        ) : null}
      </div>

      {linked ? (
        <div className="px-6 py-5">{children}</div>
      ) : (
        <form onSubmit={onConnect} className="flex flex-col gap-3 px-6 py-5" noValidate>
          <label htmlFor="board-code" className="text-sm font-semibold text-ink">
            Connect to BoardOS: type the 6-digit code on the board
          </label>
          <div className="flex flex-wrap gap-2.5">
            <input
              id="board-code"
              value={codeInput}
              onChange={(e) => onCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              placeholder="000000"
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? 'board-code-error' : undefined}
              className="h-12 w-44 rounded-[0.625rem] border border-line-strong bg-surface px-4 text-center font-mono text-xl tracking-[0.3em] text-ink placeholder:text-line-strong focus:border-brand-btn focus:outline-none focus:ring-4 focus:ring-brand-btn/15"
            />
            <Button type="submit" size="lg" loading={connecting}>
              {connecting ? 'Connecting…' : 'Connect to BoardOS'}
            </Button>
            <Button type="button" size="lg" variant="ghost" onClick={openBoard}>
              <MonitorUp className="size-4" /> Open the board here
            </Button>
          </div>
          {error ? (
            <p id="board-code-error" role="alert" className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : (
            <p className="text-sm text-muted">
              Demo: “Open the board here” opens BoardOS in a new window, standing in for the classroom screen.
            </p>
          )}
        </form>
      )}
    </Card>
  )
}

/* ---------- Remote ---------- */

function useClock(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [active])
  return now
}

const TOOLS: { tool: BoardTool; label: string; icon: ReactNode }[] = [
  { tool: 'lesson', label: 'Lesson', icon: <Presentation className="size-4" /> },
  { tool: 'draw', label: 'Draw', icon: <PenLine className="size-4" /> },
  { tool: 'graph', label: 'Graph', icon: <LineChart className="size-4" /> },
  { tool: 'solid', label: '3D', icon: <Box className="size-4" /> },
  { tool: 'tutor', label: 'Tutors', icon: <GraduationCap className="size-4" /> },
  { tool: 'quiz', label: 'Quiz', icon: <Trophy className="size-4" /> },
]

function Remote({
  board,
  slides,
  hasQuestion,
  picked,
  classSize,
  cls,
  onSend,
  onPick,
  onClear,
}: {
  board: BoardState
  slides: number
  hasQuestion: boolean
  picked: string | null
  classSize: number
  cls: string
  onSend: (patch: Partial<BoardState>) => void
  onPick: () => void
  onClear: () => void
}) {
  const now = useClock(Boolean(board.timer))
  const left = board.timer ? Math.max(0, Math.ceil((board.timer.endsAt - now) / 1000)) : 0

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <section aria-label="Slides" className="flex flex-col gap-3">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">Slides</p>
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            size="lg"
            className="flex-1"
            disabled={board.slide === 0}
            onClick={() => onSend({ slide: board.slide - 1, reveal: false, tool: 'lesson' })}
          >
            <ChevronLeft className="size-5" /> Back
          </Button>
          <span className="min-w-14 text-center font-mono text-lg font-bold tabular-nums text-ink">
            {board.slide + 1}/{slides}
          </span>
          <Button
            size="lg"
            className="flex-1"
            disabled={board.slide >= slides - 1}
            onClick={() => onSend({ slide: board.slide + 1, reveal: false, tool: 'lesson' })}
          >
            Next <ChevronRight className="size-5" />
          </Button>
        </div>
        <Button
          variant="outline"
          disabled={!hasQuestion}
          onClick={() => onSend({ reveal: !board.reveal, tool: 'lesson' })}
        >
          {board.reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          {hasQuestion ? (board.reveal ? 'Hide the answer' : 'Show the answer') : 'No question on this slide'}
        </Button>
      </section>

      <section aria-label="Board tool" className="flex flex-col gap-3">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">On the board</p>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-canvas p-1" role="group">
          {TOOLS.map((t) => (
            <button
              key={t.tool}
              type="button"
              aria-pressed={board.tool === t.tool}
              onClick={() => onSend({ tool: t.tool })}
              className={cn(
                'flex h-11 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold text-ink-soft hover:text-ink',
                board.tool === t.tool && 'bg-surface text-ink shadow-sm',
              )}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
        <Button variant="secondary" onClick={onClear}>
          <Trash2 className="size-4" /> Clear the drawing board
        </Button>
      </section>

      <section aria-label="Timer" className="flex flex-col gap-3">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">Class timer</p>
        {board.timer ? (
          <div className="flex items-center gap-3 rounded-xl border border-line bg-canvas px-4 py-2.5">
            <Timer className={cn('size-5', left === 0 ? 'text-danger' : 'text-brand-btn')} />
            <span className={cn('flex-1 font-mono text-xl font-bold tabular-nums', left === 0 ? 'text-danger' : 'text-ink')}>
              {left === 0 ? 'Time’s up' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
            </span>
            <Button variant="ghost" size="sm" onClick={() => onSend({ timer: null })}>
              Stop
            </Button>
          </div>
        ) : null}
        <div className="grid grid-cols-3 gap-2">
          {[1, 3, 5].map((min) => (
            <Button
              key={min}
              variant="secondary"
              onClick={() => onSend({ timer: { endsAt: Date.now() + min * 60_000, total: min * 60 } })}
            >
              {min} min
            </Button>
          ))}
        </div>
      </section>

      <section aria-label="Pick a student" className="flex flex-col gap-3">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">Ask the class</p>
        <Button variant="subtle" size="lg" onClick={onPick} disabled={classSize === 0}>
          <Shuffle className="size-4" /> Pick a student from {cls}
        </Button>
        <p className="text-sm text-muted" aria-live="polite">
          {classSize === 0
            ? `No students in ${cls} yet.`
            : picked
              ? (
                  <>
                    Picked: <b className="text-ink">{picked}</b>. Their name is on the board.
                  </>
                )
              : `Picks at random from ${classSize} students and shows the name on the board.`}
        </p>
      </section>
    </div>
  )
}
