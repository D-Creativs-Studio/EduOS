// BoardOS AI tutors: the class talks (or types) to a tutor in the manner of a
// scientist, writer or historical figure, or practises a language with a
// coach. Replies are spoken aloud; the microphone listens for questions.
import { Mic, MicOff, Search, Send, Square, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { cleanInput, looksLikeAttack } from '@/lib/safe-input'
import { cn } from '@/lib/utils'
import { Avatar } from './avatar'
import { TUTORS, TUTOR_GROUPS, findTutor } from './tutors'
import type { Tutor, TutorGroup } from './tutors'

interface Line {
  role: 'user' | 'model'
  text: string
}

/* ---------- Browser speech (listening and speaking) ---------- */

interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
  start: () => void
  stop: () => void
}

function makeRecognition(): Recognition | null {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  return Ctor ? new Ctor() : null
}

const canListen = () => typeof window !== 'undefined' && Boolean(makeRecognitionCtor())
function makeRecognitionCtor() {
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

/** Pick a voice for the tutor's language, falling back to English. */
function voiceFor(lang: string) {
  const voices = window.speechSynthesis?.getVoices() ?? []
  const base = lang.split('-')[0]
  return (
    voices.find((v) => v.lang === lang) ??
    voices.find((v) => v.lang.startsWith(base)) ??
    voices.find((v) => v.lang === 'en-GB') ??
    voices.find((v) => v.lang.startsWith('en')) ??
    null
  )
}

/** Text as it should be read aloud: no stray symbols. */
const forSpeech = (text: string) => text.replace(/[*_#`>]/g, '').replace(/\s+/g, ' ').trim()

async function askTutor(tutor: string, question: string, history: Line[]) {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'tutor', tutor, question, history: history.slice(-8) }),
    })
    const data = (await res.json().catch(() => ({}))) as { text?: unknown; error?: unknown }
    if (res.ok && typeof data.text === 'string' && data.text.trim()) return { text: data.text.trim() }
    if (data.error === 'not-configured') return { error: 'The AI tutors aren’t connected on this server yet.' }
    if (data.error === 'rate-limited') return { error: 'Lots of questions at once. Wait a few seconds and ask again.' }
    if (data.error === 'refused') return { error: 'I can’t answer that one. Try another question.' }
    return { error: 'The tutor couldn’t answer just now. Check the internet and try again.' }
  } catch {
    return { error: 'No internet connection. The tutors need the internet to answer.' }
  }
}

export function TutorTool() {
  const [tutorId, setTutorId] = useState(TUTORS[0].id)
  const [group, setGroup] = useState<TutorGroup | 'All'>('All')
  const [query, setQuery] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [voice, setVoice] = useState(true)
  const [talking, setTalking] = useState(false)
  const [listening, setListening] = useState(false)
  const recognition = useRef<Recognition | null>(null)
  const heard = useRef('')
  const transcript = useRef<HTMLDivElement>(null)
  const asking = useRef(0)

  const tutor = findTutor(tutorId) ?? TUTORS[0]

  // Stop speaking and listening when leaving the tutors.
  useEffect(
    () => () => {
      window.speechSynthesis?.cancel()
      recognition.current?.stop()
    },
    [],
  )

  useEffect(() => {
    transcript.current?.scrollTo({ top: transcript.current.scrollHeight, behavior: 'smooth' })
  }, [lines, busy])

  function speak(text: string, t: Tutor) {
    const synth = window.speechSynthesis
    if (!synth || !voice) return
    synth.cancel()
    const u = new SpeechSynthesisUtterance(forSpeech(text))
    const v = voiceFor(t.lang)
    if (v) u.voice = v
    u.lang = v?.lang ?? t.lang
    u.rate = 0.98
    u.onstart = () => setTalking(true)
    u.onend = () => setTalking(false)
    u.onerror = () => setTalking(false)
    synth.speak(u)
  }

  function stopSpeaking() {
    window.speechSynthesis?.cancel()
    setTalking(false)
  }

  function choose(t: Tutor) {
    stopSpeaking()
    recognition.current?.stop()
    asking.current++
    setTutorId(t.id)
    setLines([{ role: 'model', text: t.hello }])
    setBusy(false)
    setError('')
    setInput('')
    speak(t.hello, t)
  }

  async function ask(raw: string) {
    const question = cleanInput(raw, 500)
    if (!question || busy) return
    if (looksLikeAttack(question)) {
      setError('That question has characters BoardOS doesn’t accept. Try asking it in words.')
      return
    }
    stopSpeaking()
    const history = lines
    setLines((l) => [...l, { role: 'user', text: question }])
    setInput('')
    setError('')
    setBusy(true)
    const ticket = ++asking.current
    const r = await askTutor(tutor.id, question, history)
    if (ticket !== asking.current) return // switched tutor meanwhile
    setBusy(false)
    if ('error' in r) {
      setError(r.error ?? '')
      return
    }
    setLines((l) => [...l, { role: 'model', text: r.text }])
    speak(r.text, tutor)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void ask(input)
  }

  function listen() {
    if (listening) {
      recognition.current?.stop()
      return
    }
    const rec = makeRecognition()
    if (!rec) {
      setError('This browser can’t listen. Use Chrome or Edge, or type the question.')
      return
    }
    stopSpeaking()
    rec.lang = tutor.group === 'Languages' ? tutor.lang : 'en-NG'
    rec.interimResults = true
    rec.continuous = false
    heard.current = ''
    rec.onresult = (e) => {
      const text = Array.from(e.results)
        .map((r) => r[0].transcript)
        .join(' ')
      heard.current = text
      setInput(text.slice(0, 500))
    }
    rec.onerror = (e) => {
      setError(
        e.error === 'not-allowed'
          ? 'The microphone is blocked. Allow it in the browser’s address bar, or type the question.'
          : e.error === 'no-speech'
            ? 'I didn’t hear anything. Tap the microphone and speak clearly.'
            : 'Listening stopped. Try again or type the question.',
      )
    }
    rec.onend = () => {
      setListening(false)
      recognition.current = null
      if (heard.current.trim()) void ask(heard.current)
    }
    recognition.current = rec
    setError('')
    setListening(true)
    rec.start()
  }

  const shown = TUTORS.filter(
    (t) =>
      (group === 'All' || t.group === group) &&
      (!query || `${t.name} ${t.title} ${t.group}`.toLowerCase().includes(query.toLowerCase())),
  )
  const started = lines.length > 0

  return (
    <div className="flex h-full min-h-0 gap-1 max-lg:flex-col">
      <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md bg-[#2a2a2a]">
        <div className="flex items-center gap-5 border-b border-black/40 bg-[#2e2e2e] px-6 py-4">
          <div className={cn('rounded-full p-1.5 transition-shadow', talking && 'shadow-[0_0_0_6px_rgb(250_204_21/0.35)]', listening && 'shadow-[0_0_0_6px_rgb(74_222_128/0.4)]')}>
            <Avatar look={tutor.look} talking={talking} size={112} label={`${tutor.name}, illustrated`} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-3xl leading-tight text-white">{tutor.name}</p>
            <p className="mt-1 text-white/60">{tutor.title}</p>
            <p className="mt-2 text-sm font-semibold text-[#facc15]" aria-live="polite">
              {listening ? 'Listening…' : busy ? 'Thinking…' : talking ? 'Speaking…' : 'Ask me a question'}
            </p>
          </div>
          <div className="flex gap-1.5">
            {talking ? (
              <button type="button" onClick={stopSpeaking} className="flex h-11 items-center gap-2 rounded-md border border-white/15 px-3 text-sm font-semibold text-white/80 hover:bg-white/10">
                <Square className="size-4" /> Stop
              </button>
            ) : null}
            <button
              type="button"
              aria-pressed={voice}
              onClick={() => {
                if (voice) stopSpeaking()
                setVoice((v) => !v)
              }}
              title={voice ? 'Voice on' : 'Voice off'}
              aria-label={voice ? 'Turn the voice off' : 'Turn the voice on'}
              className="grid size-11 place-items-center rounded-md border border-white/15 text-white/80 hover:bg-white/10"
            >
              {voice ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
            </button>
          </div>
        </div>

        <div ref={transcript} className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {!started ? (
            <div className="grid h-full place-items-center text-center">
              <div className="max-w-xl">
                <p className="font-display text-3xl text-white/80">Talk to {tutor.name}</p>
                <p className="mt-2 text-lg text-white/50">Tap the microphone and ask out loud, or type below. Pick another tutor on the right.</p>
                <button
                  type="button"
                  onClick={() => choose(tutor)}
                  className="mt-6 h-12 rounded-md bg-[#facc15] px-5 font-bold text-[#1a1a1a] hover:bg-[#fde047]"
                >
                  Say hello
                </button>
              </div>
            </div>
          ) : (
            <ol className="flex flex-col gap-4">
              {lines.map((l, i) => (
                <li key={i} className={cn('flex gap-3', l.role === 'user' && 'justify-end')}>
                  {l.role === 'model' ? <Avatar look={tutor.look} size={40} /> : null}
                  <p
                    className={cn(
                      'max-w-[80%] whitespace-pre-line rounded-lg px-4 py-3 text-[1.3125rem] leading-relaxed',
                      l.role === 'model' ? 'bg-white/[0.07] text-white' : 'bg-[#facc15] text-[#1a1a1a]',
                    )}
                  >
                    {l.text}
                  </p>
                </li>
              ))}
              {busy ? (
                <li className="flex gap-3">
                  <Avatar look={tutor.look} size={40} />
                  <p className="rounded-lg bg-white/[0.07] px-4 py-3 text-xl text-white/60">…</p>
                </li>
              ) : null}
            </ol>
          )}
        </div>

        <div className="border-t border-white/10 px-6 py-4">
          {started && lines.length <= 2 ? (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {tutor.starters.map((s) => (
                <button key={s} type="button" onClick={() => void ask(s)} className="rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/80 hover:bg-white/10">
                  {s}
                </button>
              ))}
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="mb-2 text-sm text-[#fca5a5]">
              {error}
            </p>
          ) : null}
          <form onSubmit={submit} className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={listen}
              disabled={!canListen() || busy}
              aria-pressed={listening}
              aria-label={listening ? 'Stop listening' : 'Ask out loud'}
              title={canListen() ? 'Ask out loud' : 'This browser can’t listen'}
              className={cn(
                'grid size-14 shrink-0 place-items-center rounded-full bg-[#4ade80] text-[#0b1813] hover:bg-[#86efac] disabled:opacity-40',
                listening && 'animate-pulse bg-[#f87171] hover:bg-[#f87171]',
              )}
            >
              {listening ? <MicOff className="size-6" /> : <Mic className="size-6" />}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value.slice(0, 500))}
              maxLength={500}
              placeholder={`Ask ${tutor.name.split(',')[0]} a question…`}
              aria-label="Your question"
              className="h-14 min-w-0 flex-1 rounded-lg border border-white/15 bg-black/30 px-4 text-lg text-white placeholder:text-white/35 focus:border-[#facc15] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || busy}
              aria-label="Send"
              className="grid size-14 shrink-0 place-items-center rounded-lg bg-[#facc15] text-[#1a1a1a] hover:bg-[#fde047] disabled:opacity-40"
            >
              <Send className="size-5" />
            </button>
          </form>
          <p className="mt-2 text-xs text-white/40">
            AI tutors are illustrated characters inspired by real people. They can make mistakes: check important facts.
          </p>
        </div>
      </section>

      <aside className="flex w-[23rem] shrink-0 flex-col gap-3 rounded-md bg-[#2e2e2e] p-3 max-lg:w-full">
        <div className="flex items-center gap-2 rounded-md border border-white/15 bg-black/30 px-3">
          <Search className="size-4 text-white/45" />
          <input
            value={query}
            onChange={(e) => setQuery(cleanInput(e.target.value, 40))}
            placeholder="Find a tutor"
            aria-label="Find a tutor"
            className="h-11 min-w-0 flex-1 bg-transparent text-white placeholder:text-white/35 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(['All', ...TUTOR_GROUPS] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={group === g}
              onClick={() => setGroup(g)}
              className={cn(
                'rounded-full border px-3 py-1 text-sm',
                group === g ? 'border-[#facc15] bg-[#facc15] font-semibold text-[#1a1a1a]' : 'border-white/15 text-white/70 hover:bg-white/10',
              )}
            >
              {g}
            </button>
          ))}
        </div>
        <ul className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {shown.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => choose(t)}
                aria-current={t.id === tutor.id || undefined}
                className={cn(
                  'flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-white/[0.06]',
                  t.id === tutor.id && 'bg-white/[0.08]',
                )}
              >
                <Avatar look={t.look} size={46} />
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-white">{t.name}</span>
                  <span className="block truncate text-[0.8125rem] text-white/50">{t.title}</span>
                </span>
              </button>
            </li>
          ))}
          {shown.length === 0 ? <li className="px-2 py-4 text-sm text-white/50">No tutor matches that.</li> : null}
        </ul>
        <p className="text-xs text-white/40">{TUTORS.length} tutors</p>
      </aside>
    </div>
  )
}
