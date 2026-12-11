// BoardOS Quiz: a live class quiz. The board shows the questions; students
// join with a game PIN at /play and answer against the clock. Faster right
// answers score more, and answering right in a row earns a streak bonus.
//
// Demo: the board and the players talk over a BroadcastChannel, so players
// must be in the same browser (other tabs or windows). A school deployment
// would use a small realtime server instead.
import type { QuizQuestion } from './lessons'

export const QUIZ_CHANNEL = 'eduos-quiz'

export type Phase = 'lobby' | 'question' | 'reveal' | 'podium'

/** What players may see about a question (never the answer until reveal). */
export interface PublicQuestion {
  q: string
  options: string[]
  seconds: number
  index: number
  total: number
}

export interface PublicPlayer {
  id: string
  name: string
  score: number
  streak: number
  /** Their result for the current question, shown after reveal. */
  last: { correct: boolean; points: number } | null
}

export interface QuizState {
  pin: string
  title: string
  phase: Phase
  question: PublicQuestion | null
  endsAt: number | null
  /** Only during reveal. */
  correct: number | null
  answered: string[]
  players: PublicPlayer[]
}

export type PlayerMessage =
  | { type: 'join'; pin: string; id: string; name: string }
  | { type: 'answer'; pin: string; id: string; index: number; choice: number }
  | { type: 'leave'; pin: string; id: string }

export type HostMessage = { type: 'state'; pin: string; state: QuizState } | { type: 'ended'; pin: string }

export const ANSWER_STYLES = [
  { letter: 'A', colour: '#0ea5e9' },
  { letter: 'B', colour: '#f97316' },
  { letter: 'C', colour: '#a855f7' },
  { letter: 'D', colour: '#14b8a6' },
]

/** Up to 1000 points: 500 for being right, up to 500 more for speed, plus a streak bonus. */
export function pointsFor(correct: boolean, secondsLeft: number, seconds: number, streak: number) {
  if (!correct) return 0
  const speed = Math.max(0, Math.min(1, secondsLeft / seconds))
  const bonus = Math.min(300, Math.max(0, streak - 1) * 100)
  return Math.round(500 + 500 * speed) + bonus
}

/** Player names: letters, numbers and spaces, 1–16 characters. */
export function cleanName(raw: unknown) {
  if (typeof raw !== 'string') return ''
  return raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} .'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16)
}

export const validId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9]{8,24}$/.test(id)
export const validPin = (pin: unknown): pin is string => typeof pin === 'string' && /^\d{6}$/.test(pin)

export function randomId() {
  const bytes = new Uint8Array(8)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('') + Date.now().toString(36)
}

export function openQuizChannel<T>(onMessage: (msg: T) => void) {
  if (typeof BroadcastChannel === 'undefined') return null
  const ch = new BroadcastChannel(QUIZ_CHANNEL)
  ch.onmessage = (e: MessageEvent) => {
    const data = e.data as { type?: unknown; pin?: unknown } | null
    if (!data || typeof data.type !== 'string' || !validPin(data.pin)) return
    onMessage(data as T)
  }
  return ch
}

/** Keep only well-formed questions. */
export function cleanQuestions(list: unknown): QuizQuestion[] {
  if (!Array.isArray(list)) return []
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[<>]/g, '').trim().slice(0, max) : '')
  return list
    .map((raw: { q?: unknown; options?: unknown; correct?: unknown; seconds?: unknown }) => {
      const options = Array.isArray(raw?.options) ? raw.options.map((o) => text(o, 80)).filter(Boolean).slice(0, 4) : []
      const correct = typeof raw?.correct === 'number' ? Math.round(raw.correct) : -1
      const seconds = typeof raw?.seconds === 'number' ? Math.min(60, Math.max(10, Math.round(raw.seconds))) : 20
      return { q: text(raw?.q, 160), options, correct, seconds }
    })
    .filter((q) => q.q && q.options.length >= 2 && q.correct >= 0 && q.correct < q.options.length)
    .slice(0, 20)
}

/** Ask the AI to write a quiz on a topic. */
export async function makeQuiz(topic: string, level: string, count: number): Promise<QuizQuestion[] | { error: string }> {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'quiz', topic, level, count }),
    })
    const data = (await res.json().catch(() => ({}))) as { questions?: unknown; error?: unknown }
    if (res.ok) {
      const questions = cleanQuestions(data.questions)
      return questions.length ? questions : { error: 'The AI didn’t return usable questions. Try a clearer topic.' }
    }
    if (data.error === 'not-configured') return { error: 'Making quizzes needs the AI, which isn’t connected here.' }
    if (data.error === 'refused') return { error: 'That topic can’t be used. Try another.' }
    return { error: 'Couldn’t make a quiz just now. Try again.' }
  } catch {
    return { error: 'No internet: making a quiz needs it.' }
  }
}

/** Practice players for trying the quiz without devices. */
export const PRACTICE_NAMES = ['Amaka', 'Tunde', 'Zainab', 'Chidi', 'Fatima', 'Emeka', 'Bisi', 'Musa']
