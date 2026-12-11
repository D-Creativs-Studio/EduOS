// BoardOS Quiz for students: join with the game PIN on the board, then answer
// on this screen. Works on phones.
import { Check, Loader2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { EduosMark } from '@/components/brand/eduos-mark'
import { cn } from '@/lib/utils'
import { ANSWER_STYLES, cleanName, openQuizChannel, randomId } from './quiz'
import type { HostMessage, PlayerMessage, QuizState } from './quiz'

function playerId() {
  try {
    const saved = sessionStorage.getItem('eduos.play.id')
    if (saved && /^[a-z0-9]{8,24}$/.test(saved)) return saved
    const id = randomId()
    sessionStorage.setItem('eduos.play.id', id)
    return id
  } catch {
    return randomId()
  }
}

export function PlayPage() {
  const [id] = useState(playerId)
  const [pin, setPin] = useState('')
  const [name, setName] = useState('')
  const [joined, setJoined] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)
  const [state, setState] = useState<QuizState | null>(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<{ index: number; choice: number } | null>(null)
  const [ended, setEnded] = useState(false)
  const channel = useRef<BroadcastChannel | null>(null)
  const pinRef = useRef<string | null>(null)
  const wait = useRef(0)

  useEffect(() => {
    const ch = openQuizChannel<HostMessage>((msg) => {
      if (msg.pin !== pinRef.current) return
      if (msg.type === 'ended') {
        setEnded(true)
        return
      }
      const me = msg.state.players.find((p) => p.id === id)
      if (!me) return
      window.clearTimeout(wait.current)
      setJoining(false)
      setJoined(me.name)
      setState(msg.state)
    })
    channel.current = ch
    const leave = () => {
      if (pinRef.current) ch?.postMessage({ type: 'leave', pin: pinRef.current, id } satisfies PlayerMessage)
    }
    window.addEventListener('pagehide', leave)
    return () => {
      window.removeEventListener('pagehide', leave)
      window.clearTimeout(wait.current)
      ch?.close()
    }
  }, [id])

  useEffect(() => {
    const previous = document.title
    document.title = 'Play · BoardOS Quiz'
    return () => {
      document.title = previous
    }
  }, [])

  function join(e: FormEvent) {
    e.preventDefault()
    const code = pin.replace(/\D/g, '')
    const nick = cleanName(name)
    if (code.length !== 6) return setError('The game PIN on the board has 6 digits.')
    if (!nick) return setError('Type your name (letters and numbers).')
    if (!channel.current) return setError('This browser can’t join. Try Chrome or Edge.')
    setError('')
    setEnded(false)
    setJoining(true)
    pinRef.current = code
    channel.current.postMessage({ type: 'join', pin: code, id, name: nick } satisfies PlayerMessage)
    wait.current = window.setTimeout(() => {
      setJoining(false)
      setError('No game answered that PIN. Check the board, or ask your teacher to open the game.')
    }, 2500)
  }

  function choose(choice: number) {
    if (!state?.question || !pinRef.current) return
    setPicked({ index: state.question.index, choice })
    channel.current?.postMessage({ type: 'answer', pin: pinRef.current, id, index: state.question.index, choice } satisfies PlayerMessage)
  }

  const me = state?.players.find((p) => p.id === id)
  const rank = state && me ? state.players.findIndex((p) => p.id === id) + 1 : 0
  const q = state?.question
  const mine = picked && q && picked.index === q.index ? picked.choice : null

  return (
    <div className="fixed inset-0 flex flex-col overflow-y-auto bg-[#0e1d17] text-white">
      <header className="flex items-center justify-between px-5 py-4">
        <span className="flex items-center gap-2 font-display text-xl leading-none">
          <EduosMark className="size-7 text-[#facc15]" />
          <span>
            Board<span className="text-[#facc15]">OS</span> Quiz
          </span>
        </span>
        {joined ? (
          <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">
            {joined}
            {me ? ` · ${me.score}` : ''}
          </span>
        ) : null}
      </header>

      <main className="flex flex-1 flex-col px-5 pb-6">
        {ended ? (
          <Centre>
            <p className="font-display text-3xl">The game has ended</p>
            {me ? <p className="mt-2 text-white/70">You finished with {me.score} points.</p> : null}
            <button type="button" onClick={() => { setJoined(null); setState(null); setEnded(false) }} className="mt-6 h-12 rounded-xl bg-[#facc15] px-5 font-bold text-[#1a1a1a]">
              Join another game
            </button>
          </Centre>
        ) : !joined ? (
          <Centre>
            <form onSubmit={join} className="flex w-full max-w-sm flex-col gap-3" noValidate>
              <h1 className="text-center font-display text-3xl">Join the class quiz</h1>
              <input
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                inputMode="numeric"
                placeholder="Game PIN"
                aria-label="Game PIN"
                className="h-14 rounded-xl bg-white text-center font-mono text-2xl font-bold tracking-[0.25em] text-[#111] placeholder:font-sans placeholder:text-lg placeholder:tracking-normal placeholder:text-[#999] focus:outline-none focus:ring-4 focus:ring-[#facc15]/50"
              />
              <input
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 16))}
                placeholder="Your name"
                aria-label="Your name"
                autoComplete="nickname"
                className="h-14 rounded-xl bg-white px-4 text-center text-xl font-semibold text-[#111] placeholder:text-[#999] focus:outline-none focus:ring-4 focus:ring-[#facc15]/50"
              />
              <button type="submit" disabled={joining} className="flex h-14 items-center justify-center gap-2 rounded-xl bg-[#facc15] text-lg font-bold text-[#1a1a1a] disabled:opacity-60">
                {joining ? <Loader2 className="size-5 animate-spin" /> : null}
                {joining ? 'Joining…' : 'Join'}
              </button>
              {error ? (
                <p role="alert" className="text-center text-sm text-[#fca5a5]">
                  {error}
                </p>
              ) : null}
            </form>
          </Centre>
        ) : state?.phase === 'lobby' || !q ? (
          <Centre>
            <p className="font-display text-3xl">You’re in!</p>
            <p className="mt-2 text-lg text-white/70">Watch the board. The quiz starts soon.</p>
          </Centre>
        ) : state.phase === 'question' ? (
          mine === null ? (
            <div className="flex flex-1 flex-col gap-3">
              <p className="text-sm font-semibold text-[#facc15]">
                Question {q.index + 1} of {q.total}
              </p>
              <p className="text-xl font-semibold leading-snug">{q.q}</p>
              <div className={cn('grid flex-1 gap-3', q.options.length > 2 ? 'grid-cols-2 grid-rows-2' : 'grid-cols-1')}>
                {q.options.map((o, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => choose(i)}
                    className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl p-3 text-white active:scale-95"
                    style={{ background: ANSWER_STYLES[i].colour }}
                  >
                    <span className="text-4xl font-black">{ANSWER_STYLES[i].letter}</span>
                    <span className="text-center text-sm font-semibold leading-tight">{o}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <Centre>
              <span className="grid size-20 place-items-center rounded-2xl text-4xl font-black" style={{ background: ANSWER_STYLES[mine].colour }}>
                {ANSWER_STYLES[mine].letter}
              </span>
              <p className="mt-4 font-display text-2xl">Answer locked in</p>
              <p className="mt-1 text-white/60">Wait for the others…</p>
            </Centre>
          )
        ) : state.phase === 'reveal' ? (
          <Centre>
            {me?.last?.correct ? (
              <>
                <span className="grid size-20 place-items-center rounded-full bg-[#22c55e]">
                  <Check className="size-10" strokeWidth={3.5} />
                </span>
                <p className="mt-4 font-display text-3xl">Correct!</p>
                <p className="mt-1 text-xl font-bold text-[#86efac]">+{me.last.points}</p>
                {me.streak >= 2 ? <p className="mt-1 text-[#fdba74]">{me.streak} right in a row</p> : null}
              </>
            ) : (
              <>
                <span className="grid size-20 place-items-center rounded-full bg-[#ef4444]">
                  <X className="size-10" strokeWidth={3.5} />
                </span>
                <p className="mt-4 font-display text-3xl">{mine === null ? 'Time’s up' : 'Not this time'}</p>
                {state.correct !== null && q ? (
                  <p className="mt-1 text-white/70">
                    The answer was {ANSWER_STYLES[state.correct].letter}: {q.options[state.correct]}
                  </p>
                ) : null}
              </>
            )}
            <p className="mt-6 text-white/60">
              You’re number {rank} of {state.players.length}
            </p>
          </Centre>
        ) : (
          <Centre>
            <p className="font-display text-4xl">{rank === 1 ? 'You won!' : rank <= 3 ? `You came ${['', '1st', '2nd', '3rd'][rank]}!` : `You came number ${rank}`}</p>
            <p className="mt-2 text-xl text-white/70">{me?.score ?? 0} points</p>
          </Centre>
        )}
      </main>
    </div>
  )
}

function Centre({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-1 flex-col items-center justify-center text-center">{children}</div>
}
