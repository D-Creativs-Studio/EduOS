// BoardOS Quiz on the board: set up a quiz (from the lesson, made by AI or
// written by the teacher), let students join with a PIN, run the questions
// against the clock, show the answers and scores, and finish on a podium.
import { Bot, Check, Crown, Loader2, Play, Plus, RotateCcw, SkipForward, Trash2, Users, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { cleanInput, looksLikeAttack } from '@/lib/safe-input'
import { cn } from '@/lib/utils'
import { newCode } from './channel'
import type { Lesson, QuizQuestion } from './lessons'
import { ANSWER_STYLES, PRACTICE_NAMES, cleanName, makeQuiz, openQuizChannel, pointsFor, randomId, validId } from './quiz'
import type { HostMessage, PlayerMessage, QuizState } from './quiz'

interface Player {
  id: string
  name: string
  score: number
  streak: number
  results: (boolean | null)[]
  last: { correct: boolean; points: number } | null
  practice?: boolean
}

interface Game {
  pin: string
  title: string
  mode: 'devices' | 'teams'
  questions: QuizQuestion[]
  phase: 'lobby' | 'question' | 'reveal' | 'podium'
  index: number
  endsAt: number
  answers: Record<string, { choice: number; at: number }>
  players: Record<string, Player>
}

const TEAMS = ['Eagles', 'Lions', 'Falcons', 'Leopards']
const MAX_PLAYERS = 60

/* ---------- Game rules, as pure functions ---------- */

function reveal(g: Game): Game {
  if (g.phase !== 'question') return g
  const q = g.questions[g.index]
  const players: Record<string, Player> = {}
  for (const p of Object.values(g.players)) {
    const a = g.answers[p.id]
    const correct = a ? a.choice === q.correct : false
    const streak = correct ? p.streak + 1 : 0
    const points = a ? pointsFor(correct, (g.endsAt - a.at) / 1000, q.seconds, streak) : 0
    const results = [...p.results]
    results[g.index] = a ? correct : null
    players[p.id] = { ...p, score: p.score + points, streak, results, last: { correct, points } }
  }
  return { ...g, phase: 'reveal', players }
}

function answer(g: Game, id: string, choice: number): Game {
  if (g.phase !== 'question' || !g.players[id] || g.answers[id]) return g
  if (!Number.isInteger(choice) || choice < 0 || choice >= g.questions[g.index].options.length) return g
  const next = { ...g, answers: { ...g.answers, [id]: { choice, at: Date.now() } } }
  return Object.keys(next.players).every((p) => next.answers[p]) ? reveal(next) : next
}

function startQuestion(g: Game, index: number): Game {
  const q = g.questions[index]
  return {
    ...g,
    phase: 'question',
    index,
    answers: {},
    endsAt: Date.now() + q.seconds * 1000,
    players: Object.fromEntries(Object.entries(g.players).map(([id, p]) => [id, { ...p, last: null }])),
  }
}

const ranked = (g: Game) => Object.values(g.players).sort((a, b) => b.score - a.score)

function publicState(g: Game): QuizState {
  const q = g.questions[g.index]
  return {
    pin: g.pin,
    title: g.title,
    phase: g.phase,
    question: g.phase === 'lobby' ? null : { q: q.q, options: q.options, seconds: q.seconds, index: g.index, total: g.questions.length },
    endsAt: g.phase === 'question' ? g.endsAt : null,
    correct: g.phase === 'reveal' || g.phase === 'podium' ? q.correct : null,
    answered: Object.keys(g.answers),
    players: ranked(g).map(({ id, name, score, streak, last }) => ({ id, name, score, streak, last })),
  }
}

function useNow(ms: number, on: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    const id = window.setInterval(() => setNow(Date.now()), ms)
    return () => window.clearInterval(id)
  }, [ms, on])
  return now
}

const levelOf = (cls?: string) => {
  const l = cls?.split(' ')[0] ?? ''
  return /^(JSS[1-3]|SS[1-3])$/.test(l) ? l : 'JSS3'
}

/* ---------- The tool ---------- */

export function QuizTool({ lesson }: { lesson: Lesson | null }) {
  const [game, setGame] = useState<Game | null>(null)
  const channel = useRef<BroadcastChannel | null>(null)
  const timers = useRef<number[]>([])
  const pinRef = useRef<string | null>(null)

  // Players talk to the board over the quiz channel.
  useEffect(() => {
    const ch = openQuizChannel<PlayerMessage>((msg) => {
      if (msg.pin !== pinRef.current || !validId(msg.id)) return
      if (msg.type === 'join') {
        const name = cleanName(msg.name)
        if (!name) return
        setGame((g) => {
          if (!g || g.mode !== 'devices' || g.players[msg.id] || Object.keys(g.players).length >= MAX_PLAYERS) return g
          const taken = new Set(Object.values(g.players).map((p) => p.name.toLowerCase()))
          let unique = name
          for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${name} ${n}`
          const results = Array<boolean | null>(g.questions.length).fill(null)
          return { ...g, players: { ...g.players, [msg.id]: { id: msg.id, name: unique, score: 0, streak: 0, results, last: null } } }
        })
      } else if (msg.type === 'answer') {
        setGame((g) => (g && g.index === msg.index ? answer(g, msg.id, msg.choice) : g))
      } else if (msg.type === 'leave') {
        setGame((g) => {
          if (!g || !g.players[msg.id] || g.phase !== 'lobby') return g
          const players = { ...g.players }
          delete players[msg.id]
          return { ...g, players }
        })
      }
    })
    channel.current = ch
    return () => {
      if (pinRef.current) ch?.postMessage({ type: 'ended', pin: pinRef.current } satisfies HostMessage)
      ch?.close()
      timers.current.forEach(window.clearTimeout)
    }
  }, [])

  // Tell the players about every change.
  useEffect(() => {
    if (game) channel.current?.postMessage({ type: 'state', pin: game.pin, state: publicState(game) } satisfies HostMessage)
  }, [game])

  // Time up: show the answer.
  const phase = game?.phase
  const index = game?.index
  const endsAt = game?.endsAt
  useEffect(() => {
    if (phase !== 'question' || endsAt === undefined) return
    const id = window.setTimeout(() => setGame((g) => (g && g.index === index ? reveal(g) : g)), Math.max(0, endsAt - Date.now()) + 150)
    return () => window.clearTimeout(id)
  }, [phase, index, endsAt])

  function clearTimers() {
    timers.current.forEach(window.clearTimeout)
    timers.current = []
  }

  function begin(questions: QuizQuestion[], title: string, mode: Game['mode'], teams: number) {
    const pin = newCode()
    pinRef.current = pin
    const players: Record<string, Player> = {}
    if (mode === 'teams') {
      TEAMS.slice(0, teams).forEach((t) => {
        const id = randomId()
        players[id] = { id, name: `Team ${t}`, score: 0, streak: 0, results: Array(questions.length).fill(null), last: null }
      })
    }
    setGame({ pin, title, mode, questions, phase: 'lobby', index: 0, endsAt: 0, answers: {}, players })
  }

  function addPractice() {
    setGame((g) => {
      if (!g) return g
      const players = { ...g.players }
      const used = new Set(Object.values(players).map((p) => p.name))
      for (const name of PRACTICE_NAMES.filter((n) => !used.has(n)).slice(0, 6)) {
        const id = randomId()
        players[id] = { id, name, score: 0, streak: 0, results: Array(g.questions.length).fill(null), last: null, practice: true }
      }
      return { ...g, players }
    })
  }

  function go(i: number) {
    if (!game) return
    clearTimers()
    const next = startQuestion(game, i)
    setGame(next)
    // Practice players answer at a believable pace, right about 65% of the time.
    const q = next.questions[i]
    for (const p of Object.values(next.players).filter((x) => x.practice)) {
      const wait = 1500 + Math.random() * q.seconds * 800
      const right = Math.random() < 0.65
      const wrong = (q.correct + 1 + Math.floor(Math.random() * (q.options.length - 1))) % q.options.length
      timers.current.push(window.setTimeout(() => setGame((g) => (g && g.index === i ? answer(g, p.id, right ? q.correct : wrong) : g)), wait))
    }
  }

  function end() {
    clearTimers()
    if (pinRef.current) channel.current?.postMessage({ type: 'ended', pin: pinRef.current } satisfies HostMessage)
    pinRef.current = null
    setGame(null)
  }

  if (!game) return <QuizSetup lesson={lesson} onStart={begin} />

  if (game.phase === 'lobby') {
    const players = Object.values(game.players)
    return (
      <div className="grid h-full min-h-0 gap-1 lg:grid-cols-[1fr_24rem]">
        <section className="flex min-h-0 flex-col items-center justify-center rounded-md bg-[#2a2a2a] p-8 text-center">
          <p className="text-lg font-semibold text-[#facc15]">{game.title}</p>
          {game.mode === 'devices' ? (
            <>
              <p className="mt-4 text-2xl text-white/75">
                Join at <b className="text-white">{window.location.host}/play</b> with game PIN
              </p>
              <p className="mt-3 font-mono text-[6.5rem] font-bold leading-none tracking-[0.1em] text-white tabular-nums">
                {game.pin.slice(0, 3)} {game.pin.slice(3)}
              </p>
              <p className="mt-6 max-w-xl text-sm text-white/45">
                Demo: open /play in other tabs of this browser to join as students, or add practice players.
              </p>
            </>
          ) : (
            <>
              <p className="mt-4 font-display text-5xl text-white">Team game</p>
              <p className="mt-3 max-w-xl text-xl text-white/65">
                The class plays in {players.length} teams. Each team agrees an answer, and you tap it on the board.
              </p>
            </>
          )}
          <div className="mt-8 flex gap-2.5">
            <button
              type="button"
              disabled={!players.length}
              onClick={() => go(0)}
              className="flex h-14 items-center gap-2 rounded-lg bg-[#facc15] px-7 text-lg font-bold text-[#1a1a1a] hover:bg-[#fde047] disabled:opacity-40"
            >
              <Play className="size-5" /> Start the quiz
            </button>
            <button type="button" onClick={end} className="h-14 rounded-lg border border-white/15 px-5 font-semibold text-white/80 hover:bg-white/10">
              Cancel
            </button>
          </div>
        </section>
        <aside className="flex min-h-0 flex-col rounded-md bg-[#2e2e2e] p-4">
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-lg font-semibold text-white">
              <Users className="size-5" /> {players.length} {game.mode === 'teams' ? 'teams' : 'players'}
            </p>
            {game.mode === 'devices' ? (
              <button type="button" onClick={addPractice} className="flex h-10 items-center gap-1.5 rounded-md border border-white/15 px-3 text-sm font-semibold text-white/80 hover:bg-white/10">
                <Bot className="size-4" /> Add practice players
              </button>
            ) : null}
          </div>
          <ul className="mt-3 flex min-h-0 flex-1 flex-wrap content-start gap-2 overflow-y-auto">
            {players.map((p) => (
              <li key={p.id} className="animate-pop rounded-full bg-white/10 px-3.5 py-1.5 text-[0.9375rem] font-semibold text-white">
                {p.name}
                {p.practice ? <span className="ml-1.5 text-xs text-white/45">practice</span> : null}
              </li>
            ))}
            {players.length === 0 ? <li className="text-white/45">Waiting for players to join…</li> : null}
          </ul>
        </aside>
      </div>
    )
  }

  if (game.phase === 'podium') return <Podium game={game} onAgain={() => begin(game.questions, game.title, game.mode, Object.keys(game.players).length)} onNew={end} />

  return (
    <QuestionView
      game={game}
      onReveal={() => setGame((g) => (g ? reveal(g) : g))}
      onNext={() => (game.index + 1 < game.questions.length ? go(game.index + 1) : (clearTimers(), setGame({ ...game, phase: 'podium' })))}
      onTeamAnswer={(id, choice) => setGame((g) => (g ? answer(g, id, choice) : g))}
      onEnd={end}
    />
  )
}

/* ---------- Question and reveal ---------- */

function QuestionView({
  game,
  onReveal,
  onNext,
  onTeamAnswer,
  onEnd,
}: {
  game: Game
  onReveal: () => void
  onNext: () => void
  onTeamAnswer: (id: string, choice: number) => void
  onEnd: () => void
}) {
  const q = game.questions[game.index]
  const showing = game.phase === 'reveal'
  const now = useNow(200, !showing)
  const left = Math.max(0, Math.ceil((game.endsAt - now) / 1000))
  const players = Object.values(game.players)
  const counts = q.options.map((_, i) => Object.values(game.answers).filter((a) => a.choice === i).length)
  const most = Math.max(1, ...counts)
  const r = 34
  const c = 2 * Math.PI * r

  return (
    <div className="flex h-full min-h-0 gap-1">
      <section className="flex min-h-0 flex-1 flex-col gap-4 rounded-md bg-[#2a2a2a] p-6">
        <div className="flex items-center justify-between gap-4">
          <p className="text-lg font-semibold text-[#facc15]">
            Question {game.index + 1} of {game.questions.length}
          </p>
          <p className="text-lg text-white/70" aria-live="polite">
            {Object.keys(game.answers).length} of {players.length} answered
          </p>
        </div>
        <div className="flex items-center gap-6">
          <h2 className="min-w-0 flex-1 font-display text-[2.75rem] leading-[1.15] text-white">{q.q}</h2>
          {!showing ? (
            <svg width={88} height={88} viewBox="0 0 88 88" role="timer" aria-label={`${left} seconds left`} className="shrink-0">
              <circle cx={44} cy={44} r={r} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth={8} />
              <circle
                cx={44}
                cy={44}
                r={r}
                fill="none"
                stroke={left <= 5 ? '#f87171' : '#facc15'}
                strokeWidth={8}
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={c * (1 - (game.endsAt - now) / (q.seconds * 1000))}
                transform="rotate(-90 44 44)"
              />
              <text x={44} y={54} textAnchor="middle" fontSize={28} fontWeight={800} fill="white">
                {left}
              </text>
            </svg>
          ) : null}
        </div>

        <div className={cn('grid min-h-0 flex-1 gap-3', q.options.length > 2 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-2')}>
          {q.options.map((opt, i) => {
            const style = ANSWER_STYLES[i]
            const right = showing && i === q.correct
            return (
              <div
                key={i}
                className={cn(
                  'relative flex items-center gap-4 overflow-hidden rounded-lg px-6 py-4 transition-opacity duration-300',
                  showing && !right && 'opacity-35',
                )}
                style={{ background: style.colour }}
              >
                {showing ? (
                  <span className="absolute inset-y-0 left-0 bg-black/20 transition-[width] duration-700" style={{ width: `${(counts[i] / most) * 100}%` }} />
                ) : null}
                <span className="relative grid size-14 shrink-0 place-items-center rounded-md bg-white/25 text-3xl font-black text-white">{style.letter}</span>
                <span className="relative min-w-0 flex-1 text-[1.75rem] font-bold leading-tight text-white">{opt}</span>
                {showing ? (
                  <span className="relative flex items-center gap-2 text-2xl font-black text-white">
                    {counts[i]}
                    {right ? <Check className="size-8" strokeWidth={3.5} /> : null}
                  </span>
                ) : null}
              </div>
            )
          })}
        </div>

        {game.mode === 'teams' && !showing ? (
          <div className="flex flex-wrap gap-3 rounded-lg bg-white/[0.04] p-3">
            {players.map((p) => (
              <div key={p.id} className="flex items-center gap-1.5">
                <span className="mr-1 text-sm font-semibold text-white/80">{p.name}</span>
                {q.options.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={Boolean(game.answers[p.id])}
                    onClick={() => onTeamAnswer(p.id, i)}
                    className={cn(
                      'grid size-10 place-items-center rounded-lg text-base font-black text-white disabled:opacity-40',
                      game.answers[p.id]?.choice === i && 'ring-4 ring-white disabled:opacity-100',
                    )}
                    style={{ background: ANSWER_STYLES[i].colour }}
                    aria-label={`${p.name} answers ${ANSWER_STYLES[i].letter}`}
                  >
                    {ANSWER_STYLES[i].letter}
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : null}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onEnd} className="h-12 rounded-md border border-white/15 px-4 font-semibold text-white/70 hover:bg-white/10">
            End quiz
          </button>
          {showing ? (
            <button type="button" onClick={onNext} className="flex h-12 items-center gap-2 rounded-md bg-[#facc15] px-6 text-lg font-bold text-[#1a1a1a] hover:bg-[#fde047]">
              {game.index + 1 < game.questions.length ? 'Next question' : 'See the winners'} <SkipForward className="size-5" />
            </button>
          ) : (
            <button type="button" onClick={onReveal} className="h-12 rounded-md border border-white/15 px-5 font-semibold text-white/85 hover:bg-white/10">
              Show the answer now
            </button>
          )}
        </div>
      </section>

      {showing ? (
        <aside className="animate-slide flex w-80 shrink-0 flex-col rounded-md bg-[#2e2e2e] p-4">
          <p className="font-display text-2xl text-white">Scores</p>
          <ol className="mt-3 flex flex-col gap-1.5">
            {ranked(game)
              .slice(0, 8)
              .map((p, i) => (
                <li key={p.id} className={cn('flex items-center gap-3 rounded-md px-3 py-2', i === 0 ? 'bg-[#facc15]/15' : 'bg-white/[0.05]')}>
                  <span className="w-5 text-center font-bold text-white/60">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-white">{p.name}</span>
                  {p.last?.points ? <span className="text-sm font-bold text-[#86efac]">+{p.last.points}</span> : null}
                  {p.streak >= 2 ? <span className="text-xs font-bold text-[#fdba74]">{p.streak} in a row</span> : null}
                  <span className="w-14 text-right font-mono font-bold text-white tabular-nums">{p.score}</span>
                </li>
              ))}
          </ol>
        </aside>
      ) : null}
    </div>
  )
}

/* ---------- Winners ---------- */

function Podium({ game, onAgain, onNew }: { game: Game; onAgain: () => void; onNew: () => void }) {
  const top = ranked(game)
  const places = [top[1], top[0], top[2]]
  const heights = ['h-40', 'h-56', 'h-28']
  const players = Object.values(game.players)
  return (
    <div className="grid h-full min-h-0 gap-1 lg:grid-cols-[1fr_24rem]">
      <section className="flex min-h-0 flex-col items-center justify-end rounded-md bg-[#2a2a2a] p-8">
        <p className="mb-auto font-display text-4xl text-white">{game.title}: the winners</p>
        <div className="flex items-end gap-4">
          {places.map((p, i) =>
            p ? (
              <div key={p.id} className="animate-rise flex w-52 flex-col items-center" style={{ animationDelay: `${[400, 900, 0][i]}ms` }}>
                {i === 1 ? <Crown className="mb-2 size-10 text-[#facc15]" /> : null}
                <p className="max-w-full truncate text-2xl font-bold text-white">{p.name}</p>
                <p className="font-mono text-lg text-white/70 tabular-nums">{p.score} pts</p>
                <div
                  className={cn('mt-3 grid w-full place-items-center rounded-t-2xl text-5xl font-black text-[#1a1a1a]', heights[i])}
                  style={{ background: ['#cbd5e1', '#facc15', '#fdba74'][i] }}
                >
                  {[2, 1, 3][i]}
                </div>
              </div>
            ) : (
              <div key={i} className="w-52" />
            ),
          )}
        </div>
      </section>
      <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto rounded-md bg-[#2e2e2e] p-4">
        <p className="font-display text-2xl text-white">How the class did</p>
        <ol className="flex flex-col gap-2.5">
          {game.questions.map((q, i) => {
            const right = players.filter((p) => p.results[i]).length
            const pct = players.length ? Math.round((right / players.length) * 100) : 0
            return (
              <li key={i}>
                <p className="flex justify-between gap-3 text-sm text-white/80">
                  <span className="truncate">
                    {i + 1}. {q.q}
                  </span>
                  <b className={pct < 50 ? 'text-[#fca5a5]' : 'text-[#86efac]'}>{pct}%</b>
                </p>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                  <div className={cn('h-full rounded-full', pct < 50 ? 'bg-[#f87171]' : 'bg-[#4ade80]')} style={{ width: `${pct}%` }} />
                </div>
                {pct < 50 ? <p className="mt-0.5 text-xs text-[#fca5a5]">Worth going over again</p> : null}
              </li>
            )
          })}
        </ol>
        <div className="mt-auto flex gap-2">
          <button type="button" onClick={onAgain} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-md bg-[#facc15] font-bold text-[#1a1a1a] hover:bg-[#fde047]">
            <RotateCcw className="size-4" /> Play again
          </button>
          <button type="button" onClick={onNew} className="h-12 flex-1 rounded-md border border-white/15 font-semibold text-white/85 hover:bg-white/10">
            New quiz
          </button>
        </div>
      </aside>
    </div>
  )
}

/* ---------- Setting up ---------- */

function QuizSetup({
  lesson,
  onStart,
}: {
  lesson: Lesson | null
  onStart: (questions: QuizQuestion[], title: string, mode: Game['mode'], teams: number) => void
}) {
  const [questions, setQuestions] = useState<QuizQuestion[]>(lesson?.quiz ?? [])
  const [title, setTitle] = useState(lesson ? `${lesson.topic.split(':')[0]} quiz` : 'Class quiz')
  const [mode, setMode] = useState<Game['mode']>('devices')
  const [teams, setTeams] = useState(4)
  const [topic, setTopic] = useState(lesson?.topic ?? '')
  const [level, setLevel] = useState(levelOf(lesson?.cls))
  const [count, setCount] = useState(5)
  const [making, setMaking] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState({ q: '', options: ['', '', '', ''], correct: 0, seconds: 20 })

  async function generate(e: FormEvent) {
    e.preventDefault()
    const t = cleanInput(topic, 120)
    if (!t) return
    if (looksLikeAttack(t)) {
      setError('That topic has characters BoardOS doesn’t accept.')
      return
    }
    setMaking(true)
    setError('')
    const r = await makeQuiz(t, level, count)
    setMaking(false)
    if ('error' in r) setError(r.error)
    else {
      setQuestions(r)
      setTitle(`${t} quiz`.slice(0, 60))
    }
  }

  function addOwn(e: FormEvent) {
    e.preventDefault()
    const q = cleanInput(draft.q, 160)
    const options = draft.options.map((o) => cleanInput(o, 80))
    const filled = options.filter(Boolean)
    if (!q || filled.length < 2 || !options[draft.correct]) {
      setError('Write the question, at least two answers, and mark the right one.')
      return
    }
    if ([q, ...filled].some(looksLikeAttack)) {
      setError('That question has characters BoardOS doesn’t accept.')
      return
    }
    // Keep answers in order without gaps, tracking where the right one went.
    const right = options[draft.correct]
    setQuestions((list) => [...list, { q, options: filled, correct: filled.indexOf(right), seconds: draft.seconds }])
    setDraft({ q: '', options: ['', '', '', ''], correct: 0, seconds: 20 })
    setError('')
  }

  return (
    <div className="grid h-full min-h-0 gap-1 lg:grid-cols-[1fr_26rem]">
      <section className="flex min-h-0 flex-col rounded-md bg-[#2a2a2a] p-5">
        <div className="flex items-center gap-3">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, 60))}
            aria-label="Quiz name"
            className="min-w-0 flex-1 bg-transparent font-display text-3xl text-white focus:outline-none"
          />
          <span className="text-white/50">{questions.length} questions</span>
        </div>
        <ol className="mt-4 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
          {questions.map((q, i) => (
            <li key={i} className="flex gap-3 rounded-md bg-white/[0.05] px-4 py-3">
              <span className="font-bold text-white/50">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-white">{q.q}</p>
                <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {q.options.map((o, j) => (
                    <span key={j} className={j === q.correct ? 'font-bold text-[#86efac]' : 'text-white/55'}>
                      {ANSWER_STYLES[j].letter}. {o}
                      {j === q.correct ? ' ✓' : ''}
                    </span>
                  ))}
                </p>
              </div>
              <span className="text-sm text-white/45">{q.seconds}s</span>
              <button type="button" aria-label="Remove this question" onClick={() => setQuestions((l) => l.filter((_, k) => k !== i))} className="grid size-8 place-items-center rounded-lg text-white/45 hover:bg-white/10 hover:text-white">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
          {questions.length === 0 ? <li className="py-6 text-center text-white/45">No questions yet. Make some with AI or write your own.</li> : null}
        </ol>

        <form onSubmit={addOwn} className="mt-3 flex flex-col gap-2 rounded-md border border-white/10 p-3">
          <p className="text-sm font-semibold text-white/70">Write your own question</p>
          <input
            value={draft.q}
            onChange={(e) => setDraft((d) => ({ ...d, q: e.target.value.slice(0, 160) }))}
            placeholder="Question"
            className="h-11 rounded-lg border border-white/15 bg-black/30 px-3 text-white placeholder:text-white/30 focus:border-[#facc15] focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            {draft.options.map((o, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label={`Answer ${ANSWER_STYLES[i].letter} is right`}
                  aria-pressed={draft.correct === i}
                  onClick={() => setDraft((d) => ({ ...d, correct: i }))}
                  className={cn('grid size-9 shrink-0 place-items-center rounded-lg font-black text-white', draft.correct !== i && 'opacity-45')}
                  style={{ background: ANSWER_STYLES[i].colour }}
                >
                  {draft.correct === i ? <Check className="size-4" /> : ANSWER_STYLES[i].letter}
                </button>
                <input
                  value={o}
                  onChange={(e) => setDraft((d) => ({ ...d, options: d.options.map((x, j) => (j === i ? e.target.value.slice(0, 80) : x)) }))}
                  placeholder={`Answer ${ANSWER_STYLES[i].letter}`}
                  className="h-9 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/30 px-2.5 text-sm text-white placeholder:text-white/30 focus:border-[#facc15] focus:outline-none"
                />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-white/60">
              Seconds
              <select
                value={draft.seconds}
                onChange={(e) => setDraft((d) => ({ ...d, seconds: Number(e.target.value) }))}
                className="h-9 rounded-lg border border-white/15 bg-[#2e2e2e] px-2 text-white"
              >
                {[10, 15, 20, 30, 45, 60].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <button type="submit" className="ml-auto flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-sm font-semibold text-white/85 hover:bg-white/10">
              <Plus className="size-4" /> Add question
            </button>
          </div>
        </form>
      </section>

      <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto rounded-md bg-[#2e2e2e] p-4">
        <form onSubmit={generate} className="flex flex-col gap-2">
          <p className="font-semibold text-white">Make a quiz with AI</p>
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value.slice(0, 120))}
            placeholder="Topic, e.g. Photosynthesis"
            aria-label="Quiz topic"
            className="h-11 rounded-lg border border-white/15 bg-black/30 px-3 text-white placeholder:text-white/30 focus:border-[#facc15] focus:outline-none"
          />
          <div className="flex gap-2">
            <select value={level} onChange={(e) => setLevel(e.target.value)} aria-label="Class level" className="h-11 flex-1 rounded-lg border border-white/15 bg-[#2e2e2e] px-2 text-white">
              {['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <select value={count} onChange={(e) => setCount(Number(e.target.value))} aria-label="Number of questions" className="h-11 flex-1 rounded-lg border border-white/15 bg-[#2e2e2e] px-2 text-white">
              {[3, 5, 8, 10].map((n) => (
                <option key={n} value={n}>
                  {n} questions
                </option>
              ))}
            </select>
          </div>
          <button type="submit" disabled={making || !topic.trim()} className="flex h-11 items-center justify-center gap-2 rounded-lg border border-[#facc15]/60 font-semibold text-[#facc15] hover:bg-[#facc15]/10 disabled:opacity-40">
            {making ? <Loader2 className="size-4 animate-spin" /> : null}
            {making ? 'Writing questions…' : 'Make the questions'}
          </button>
          {lesson?.quiz.length ? (
            <button type="button" onClick={() => setQuestions(lesson.quiz)} className="text-left text-sm font-semibold text-white/60 hover:text-white">
              Use this lesson’s {lesson.quiz.length} questions instead
            </button>
          ) : null}
        </form>

        {error ? (
          <p role="alert" className="flex items-start gap-2 text-sm text-[#fca5a5]">
            <X className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <p className="font-semibold text-white">How the class plays</p>
          <ChoiceButton on={mode === 'devices'} onClick={() => setMode('devices')} title="Each student on a device" body="Students join with a game PIN and answer on their own screen." />
          <ChoiceButton on={mode === 'teams'} onClick={() => setMode('teams')} title="Teams, no devices" body="Split the class into teams; you tap each team’s answer on the board." />
          {mode === 'teams' ? (
            <div className="flex gap-1.5">
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={teams === n}
                  onClick={() => setTeams(n)}
                  className={cn('h-10 flex-1 rounded-lg border text-sm font-semibold', teams === n ? 'border-[#facc15] text-[#facc15]' : 'border-white/15 text-white/70')}
                >
                  {n} teams
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <button
          type="button"
          disabled={questions.length === 0}
          onClick={() => onStart(questions, title.trim() || 'Class quiz', mode, teams)}
          className="mt-auto flex h-14 items-center justify-center gap-2 rounded-lg bg-[#facc15] text-lg font-bold text-[#1a1a1a] hover:bg-[#fde047] disabled:opacity-40"
        >
          <Play className="size-5" /> Open the game
        </button>
      </aside>
    </div>
  )
}

function ChoiceButton({ on, onClick, title, body }: { on: boolean; onClick: () => void; title: string; body: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn('rounded-md border px-3.5 py-2.5 text-left', on ? 'border-[#facc15] bg-[#facc15]/10' : 'border-white/10 hover:bg-white/[0.05]')}
    >
      <span className={cn('block font-semibold', on ? 'text-[#facc15]' : 'text-white')}>{title}</span>
      <span className="mt-0.5 block text-sm text-white/55">{body}</span>
    </button>
  )
}
