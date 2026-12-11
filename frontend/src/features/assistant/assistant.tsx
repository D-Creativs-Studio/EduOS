import { ArrowUp, Check, Copy, FileSpreadsheet, FileText, ImageIcon, Lock, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import type { ClipboardEvent, CSSProperties, DragEvent, FormEvent, KeyboardEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useNotify } from '@/components/app/toast'
import { VERIFICATION_PATH } from '@/components/app/verification-lock'
import { findNavItem, shellTitle } from '@/lib/nav'
import { lockPageScroll } from '@/lib/scroll-lock'
import { cleanInput, looksLikeAttack } from '@/lib/safe-input'
import { readScreen } from './screen'
import { useRoster } from '@/features/classes/roster'
import { useOnboarding } from '@/features/onboarding/state'
import { useStaff } from '@/features/staff/store'
import { useTour } from '@/features/tour/store'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import { STARTERS, respond } from './engine'
import { askGemini, schoolContext } from './gemini'
import { RichText } from './rich-text'
import type { ChatTurn } from './gemini'
import type { Reply } from './engine'
import { PANEL_WIDTH, setAssistantOpen, useAssistantOpen } from './panel'
import { AI_MAX_BYTES, KIND_LABEL, PICKERS, attachmentReply, forAi, formatSize, prepare } from './attachments'
import type { Attachment, Picker } from './attachments'

/* ---------- Conversation, kept while the app is open ---------- */

type ActionState = 'pending' | 'done' | 'cancelled'

interface Message {
  id: number
  role: 'user' | 'assistant'
  text?: string
  reply?: Reply
  action?: ActionState
  attachments?: Attachment[]
}

let messages: Message[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

function push(m: Omit<Message, 'id'>) {
  messages = [...messages, { ...m, id: nextId++ }]
  emit()
}
function patch(id: number, p: Partial<Message>) {
  messages = messages.map((m) => (m.id === id ? { ...m, ...p } : m))
  emit()
}
function clear() {
  messages = []
  emit()
}
function useMessages() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => messages,
  )
}

/* ---------- Sparkle mark ---------- */

function star(cx: number, cy: number, r: number) {
  const k = r * 0.16
  return `M${cx} ${cy - r}Q${cx + k} ${cy - k} ${cx + r} ${cy}Q${cx + k} ${cy + k} ${cx} ${cy + r}Q${cx - k} ${cy + k} ${cx - r} ${cy}Q${cx - k} ${cy - k} ${cx} ${cy - r}Z`
}

/** Two four-point sparkles in EduOS greens. */
export function SparkleMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${id}g`} x1="6" y1="10" x2="40" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7cf0c0" />
          <stop offset="0.5" stopColor="#22c98a" />
          <stop offset="1" stopColor="#0b7a6e" />
        </linearGradient>
      </defs>
      <path d={star(19, 28, 15)} fill={`url(#${id}g)`} />
      <path d={star(35.5, 12.5, 7.5)} fill={`url(#${id}g)`} />
    </svg>
  )
}

/* ---------- Pieces of a reply ---------- */

/** A small tappable example the admin can send as-is. */
function SuggestionPill({ text, onAsk }: { text: string; onAsk: (text: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onAsk(text)}
      title={text}
      className="max-w-full truncate rounded-full border border-line-strong bg-surface px-3 py-1.5 text-left text-[0.8125rem] font-medium text-ink-soft transition-colors hover:border-brand-btn hover:bg-brand-soft hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
    >
      {text}
    </button>
  )
}

/** Shown while a reply is being worked out, a different word every moment. */
const THINKING_WORDS = [
  'Pedagogising', 'Matriculating', 'Tabulating', 'Collating', 'Annotating', 'Conjugating',
  'Syllabifying', 'Cogitating', 'Extrapolating', 'Recapitulating', 'Elucidating', 'Hypothesising',
  'Invigilating', 'Transcribing', 'Enumerating', 'Declining nouns', 'Parsing the syllabus',
  'Peer-reviewing', 'Cross-referencing', 'Deliberating', 'Synthesising', 'Moderating scripts',
  'Consulting the timetable', 'Sharpening pencils', 'Marking the register', 'Ruminating',
]

/** Types a word out a letter at a time, holds it, then asks for the next. */
function RevealWord({ word, onDone }: { word: string; onDone: () => void }) {
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [shown, setShown] = useState(reduce ? word.length : 0)
  const full = shown >= word.length
  useEffect(() => {
    const t = full
      ? window.setTimeout(onDone, 900)
      : window.setTimeout(() => setShown((n) => n + 1), 38)
    return () => window.clearTimeout(t)
  }, [full, shown, onDone])
  return (
    <span className="ai-shimmer text-sm font-semibold" aria-hidden="true">
      {word.slice(0, shown)}
      {full ? '…' : null}
    </span>
  )
}

function ThinkingLine() {
  const [i, setI] = useState(() => Math.floor(Math.random() * THINKING_WORDS.length))
  const next = useCallback(
    () => setI((n) => (n + 1 + Math.floor(Math.random() * 4)) % THINKING_WORDS.length),
    [],
  )
  return (
    <li className="flex items-center gap-2.5" aria-label="Thinking">
      <span className="grid size-7 place-items-center rounded-full bg-brand-soft">
        <SparkleMark className="size-4 animate-spin [animation-duration:2.4s] motion-reduce:animate-none" />
      </span>
      <RevealWord key={i} word={THINKING_WORDS[i]} onDone={next} />
    </li>
  )
}

function CopyCode({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="mt-2 flex items-start gap-2 rounded-xl border border-line bg-head px-3 py-2">
      <p className="min-w-0 flex-1 whitespace-pre-wrap break-words font-mono text-[0.8125rem] font-semibold text-ink">{value}</p>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(value)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1500)
        }}
        aria-label={copied ? 'Copied' : 'Copy'}
        className="grid size-7 shrink-0 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-btn/30"
      >
        {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      </button>
    </div>
  )
}

function AssistantBubble({
  m,
  onAsk,
  onConfirm,
  onCancel,
}: {
  m: Message
  onAsk: (text: string) => void
  onConfirm: () => void
  onCancel: () => void
}) {
  const r = m.reply!
  return (
    <div className="flex gap-2.5">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft">
        <SparkleMark className="size-4" />
      </span>
      <div className="min-w-0 flex-1 text-[0.9375rem] leading-relaxed text-ink">
        <RichText text={r.text} />

        {r.items?.length ? (
          <ul className="mt-2 overflow-hidden rounded-xl border border-line">
            {r.items.map((item) => (
              <li key={item.title} className="border-t border-line-soft px-3 py-2 first:border-t-0">
                {item.to ? (
                  <Link to={item.to} className="block truncate text-sm font-semibold text-ink hover:text-brand-btn hover:underline">
                    {item.title}
                  </Link>
                ) : (
                  <p className="truncate text-sm font-semibold">{item.title}</p>
                )}
                {item.sub ? <p className="truncate text-[0.8125rem] text-muted">{item.sub}</p> : null}
              </li>
            ))}
            {r.more ? <li className="border-t border-line-soft px-3 py-2 text-[0.8125rem] text-muted">{r.more}</li> : null}
          </ul>
        ) : null}

        {r.code ? <CopyCode value={r.code} /> : null}

        {r.action ? (
          <div
            className={cn(
              'mt-2.5 rounded-xl border px-3 py-2.5',
              m.action === 'pending' ? 'border-brand-btn/40 bg-brand-soft' : 'border-line bg-head',
            )}
          >
            <p className="text-sm font-semibold">{r.action.summary}</p>
            {m.action === 'pending' ? (
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={onConfirm}
                  className="h-9 rounded-lg bg-brand-btn px-3.5 text-sm font-semibold text-white hover:bg-brand-deep focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/25"
                >
                  {r.action.confirmLabel}
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  className="h-9 rounded-lg border border-line-strong bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-canvas focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <p className="mt-0.5 flex items-center gap-1.5 text-[0.8125rem] text-muted">
                {m.action === 'done' ? (
                  <>
                    <Check className="size-3.5 text-success" aria-hidden="true" /> Done
                  </>
                ) : (
                  'Cancelled'
                )}
              </p>
            )}
          </div>
        ) : null}

        {r.links?.length ? (
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {r.links.map((l) => (
              <Link key={l.to} to={l.to} className="text-sm font-semibold text-brand-btn hover:underline">
                {l.label} →
              </Link>
            ))}
          </div>
        ) : null}

        {r.suggestions?.length ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {r.suggestions.slice(0, 3).map((s) => (
              <SuggestionPill key={s} text={s} onAsk={onAsk} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}

/* ---------- Attachments ---------- */

/** One attached file: a thumbnail for images, an icon card for documents. */
function AttachmentChip({ file, onRemove }: { file: Attachment; onRemove?: () => void }) {
  const remove = onRemove ? (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove ${file.name}`}
      className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full border border-line bg-surface text-ink shadow-sm hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-btn/40"
    >
      <X className="size-3" aria-hidden="true" />
    </button>
  ) : null
  if (file.kind === 'image' && file.url) {
    return (
      <div className="relative shrink-0">
        <img src={file.url} alt={file.name} className="size-14 rounded-xl border border-line object-cover" />
        {remove}
      </div>
    )
  }
  const Icon = file.kind === 'pdf' ? FileText : FileSpreadsheet
  return (
    <div className="relative flex w-[12.5rem] max-w-full items-center gap-2 rounded-xl border border-line bg-surface p-1.5 pr-3 text-left">
      <span
        className={cn(
          'grid size-10 shrink-0 place-items-center rounded-lg text-white',
          file.kind === 'pdf' ? 'bg-danger' : 'bg-success',
        )}
      >
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[0.8125rem] font-semibold text-ink">{file.name}</span>
        <span className="block truncate text-xs text-muted">
          {KIND_LABEL[file.kind]} · {formatSize(file.size)}
        </span>
      </span>
      {remove}
    </div>
  )
}

const ATTACH_BUTTONS: { picker: Picker; title: string; icon: typeof ImageIcon; tone: string }[] = [
  { picker: 'image', title: 'Attach an image (PNG, JPG, WebP, GIF)', icon: ImageIcon, tone: 'text-brand-fg' },
  { picker: 'pdf', title: 'Attach a PDF', icon: FileText, tone: 'text-danger' },
  { picker: 'sheet', title: 'Attach a spreadsheet (Excel .xlsx or CSV)', icon: FileSpreadsheet, tone: 'text-success' },
]

/* ---------- The panel ---------- */

/**
 * Floating AI button (desktop only) and the side chat it opens. The admin
 * asks in plain English; the assistant answers from the school's data and
 * makes changes after they confirm.
 */
/** Longest message EduOS AI accepts (the server allows the same). */
const MAX_MESSAGE = 1_000

/** Below desktop width (64rem) the assistant opens full screen. */
const FULL_SCREEN_QUERY = '(max-width: 63.999rem)'
function useFullScreenPanel() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(FULL_SCREEN_QUERY)
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    },
    () => window.matchMedia(FULL_SCREEN_QUERY).matches,
  )
}

export function Assistant() {
  const panelOpen = useAssistantOpen()
  const [draft, setDraft] = useState('')
  const [thinking, setThinking] = useState(false)
  const [files, setFiles] = useState<Attachment[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const list = useMessages()
  const roster = useRoster()
  const staff = useStaff()
  const { state, setWorkflow, kycComplete } = useOnboarding()
  const notify = useNotify()
  // The assistant is for verified schools only.
  const open = panelOpen && kycComplete
  const { setPref } = useTheme()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Shown under the title so it's clear the assistant knows where you are.
  const section = findNavItem(pathname)
  const leaf = decodeURIComponent(pathname.replace(/\/$/, '').split('/').pop() ?? '')
  const seeing = shellTitle(pathname) ?? `${section.label} · ${leaf.charAt(0).toUpperCase()}${leaf.slice(1)}`
  const tour = useTour()
  const input = useRef<HTMLTextAreaElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  const first = state.account.fullName.trim().split(/\s+/)[0]

  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [list, thinking])

  useEffect(() => {
    if (!open) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAssistantOpen(false)
        button.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  function openPicker(kind: Picker) {
    const el = picker.current
    if (!el) return
    el.accept = PICKERS[kind]
    el.click()
  }

  async function attach(picked: File[]) {
    if (!picked.length) return
    const { ok, error } = await prepare(picked, files.length)
    setFiles((cur) => [...cur, ...ok])
    setFileError(error)
    input.current?.focus()
  }

  function detach(id: number) {
    setFiles((cur) => {
      const gone = cur.find((f) => f.id === id)
      if (gone?.url) URL.revokeObjectURL(gone.url)
      return cur.filter((f) => f.id !== id)
    })
    setFileError(null)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    void attach([...e.dataTransfer.files])
  }

  function onPaste(e: ClipboardEvent) {
    const pasted = [...e.clipboardData.files]
    if (pasted.length) {
      e.preventDefault()
      void attach(pasted)
    }
  }

  function ask(text: string) {
    const q = cleanInput(text, MAX_MESSAGE).trim()
    const sent = text === draft ? files : []
    if ((!q && !sent.length) || thinking) return
    if (looksLikeAttack(q)) {
      // Plainly an attack (SQL or script injection and the like): answer
      // here and send nothing to the server.
      push({ role: 'user', text: q })
      push({
        role: 'assistant',
        reply: {
          text: 'I can’t send that. It looks like code meant to attack a system (for example SQL or script injection), so I’ve left it out. Ask me in plain words and I’ll help.',
        },
      })
      setDraft('')
      return
    }
    push({ role: 'user', text: q || undefined, attachments: sent.length ? sent : undefined })
    setDraft('')
    if (sent.length) setFiles([])
    setFileError(null)
    if (input.current) {
      input.current.style.height = ''
      input.current.style.overflowY = ''
    }
    // Read the page now, as the admin sees it while asking.
    const screen = readScreen()
    // The conversation so far, for EduOS AI to follow on from.
    const history: ChatTurn[] = list
      .map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('model' as const),
        text: (m.role === 'user' ? m.text : m.reply?.text) ?? '',
      }))
      .filter((t) => t.text)
      .slice(-10)
    setThinking(true)

    // Pages the reply opens wait until the reply shows.
    const opens: string[] = []
    let held = true
    const go = (to: string) => (held ? opens.push(to) : navigate(to))

    void (async () => {
      // Files EduOS AI can read (PDFs, images, CSV) go to it with the
      // question, which is then about those files.
      if (sent.some((f) => f.kind !== 'xlsx')) {
        const payload = await forAi(sent)
        const text = payload
          ? await askGemini(q, schoolContext({ school: state, roster, staff, screen }), history, payload)
          : null
        if (text) {
          const excel = sent.filter((f) => f.kind === 'xlsx')
          push({
            role: 'assistant',
            reply: {
              text: excel.length
                ? `${text}\n\nI couldn’t open ${excel.map((f) => f.name).join(', ')}: save Excel files as CSV and attach them again.`
                : text,
            },
          })
          setThinking(false)
          return
        }
        if (!payload) {
          push({
            role: 'assistant',
            reply: {
              ...attachmentReply(sent),
              text: `Those files are too big for me to read in one go (over ${formatSize(AI_MAX_BYTES)} together). Try a smaller file or send them one at a time.`,
            },
          })
          setThinking(false)
          return
        }
      }

      const reply = q
        ? respond(q, { roster, staff, school: state, setWorkflow, setTheme: setPref, navigate: go, screen })
        : null
      let answer = reply
      if (reply?.fallback) {
        // Not something the built-in assistant knows: ask EduOS AI. If it
        // isn't set up or doesn't answer, keep the built-in reply.
        const text = await askGemini(q, schoolContext({ school: state, roster, staff, screen }), history)
        if (text) answer = { text }
      } else {
        await new Promise((done) => window.setTimeout(done, 4500 + Math.random() * 1000))
      }
      if (sent.length) push({ role: 'assistant', reply: attachmentReply(sent) })
      if (answer) push({ role: 'assistant', reply: answer, action: answer.action ? 'pending' : undefined })
      held = false
      opens.forEach((to) => navigate(to))
      setThinking(false)
    })()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    ask(draft)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      ask(draft)
    }
  }

  // Tablets: the assistant covers the screen, so hold the page still under
  // it, and let Escape close it.
  const fullScreen = useFullScreenPanel()
  useEffect(() => {
    if (!open || !fullScreen) return
    return lockPageScroll()
  }, [open, fullScreen])
  useEffect(() => {
    if (!open) return
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && fullScreen) setAssistantOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, fullScreen])

  // Out of the way while the product tour runs.
  if (tour?.status === 'running') return null

  return (
    <>
      {/* Not on Messages: it would sit over the reply box. */}
      {open || pathname.startsWith('/app/messages') ? null : (
        <button
          ref={button}
          type="button"
          onClick={() => {
            if (kycComplete) {
              setAssistantOpen(true)
              return
            }
            notify('Verify your school first', 'EduOS AI unlocks once your documents are approved.')
            navigate(VERIFICATION_PATH)
          }}
          aria-label={kycComplete ? 'Ask EduOS AI' : 'Ask EduOS AI (locked until your school is verified)'}
          title={kycComplete ? undefined : 'Locked until your school is verified'}
          className="group fixed bottom-24 right-5 z-40 flex h-14 items-center gap-2.5 rounded-full border border-line bg-surface pl-3 pr-5 text-[0.9375rem] font-semibold text-ink shadow-[0_0.625rem_1.875rem_-0.5rem_rgb(12_91_60/0.45),0_0_0_0.25rem_rgb(34_201_138/0.12)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/30 motion-reduce:transition-none lg:bottom-10 lg:right-6"
        >
          <SparkleMark className="size-8 transition-transform group-hover:rotate-12 motion-reduce:transition-none" />
          Ask AI
          {kycComplete ? null : <Lock className="size-4 text-muted" aria-hidden="true" />}
        </button>
      )}

      {open ? (
        <aside
          role="dialog"
          aria-modal="false"
          aria-label="EduOS AI assistant"
          style={{ '--ai-panel-w': PANEL_WIDTH } as CSSProperties}
          className={cn(
            'ai-panel animate-fade fixed z-40 flex flex-col bg-surface',
            // Tablets: full screen, like ChatGPT. Desktop: a side panel.
            'inset-0 z-[55] pt-[env(safe-area-inset-top)]',
            'lg:inset-y-0 lg:left-auto lg:right-0 lg:z-40 lg:w-[var(--ai-panel-w)] lg:border-l lg:border-line lg:pt-0 max-[75rem]:lg:shadow-panel',
          )}
        >
          <header className="flex items-center gap-3 border-b border-line px-5 py-4 max-lg:px-6">
            <span className="grid size-9 place-items-center rounded-xl bg-brand-soft">
              <SparkleMark className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg leading-tight text-ink">EduOS AI</h2>
              <p className="truncate text-xs text-muted">Can see: {seeing}</p>
            </div>
            {list.length ? (
              <button
                type="button"
                onClick={clear}
                aria-label="Start a new chat"
                title="New chat"
                className="grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setAssistantOpen(false)
                window.setTimeout(() => button.current?.focus(), 0)
              }}
              aria-label="Close the assistant"
              className="grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </header>

          <div ref={scroller} className="hover-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-8 pt-5 max-lg:px-6 max-lg:pb-12 max-lg:pt-8" aria-live="polite">
            {/* On tablets the chat reads down one centred column. */}
            <div className="h-full max-lg:mx-auto max-lg:w-full max-lg:max-w-3xl">
            {list.length === 0 ? (
              <div className="flex h-full flex-col justify-end gap-4 max-lg:items-center max-lg:justify-center max-lg:text-center">
                <div className="max-lg:flex max-lg:flex-col max-lg:items-center">
                  <SparkleMark className="size-11 max-lg:size-14" />
                  <p className="mt-3 font-display text-[1.6rem] leading-tight text-ink max-lg:text-[2.25rem]">
                    {first ? `Hi ${first}, what do you need?` : 'What do you need?'}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
                    I can look up students, staff and fees, place students in classes, reset passwords, run workflows and
                    draft announcements. I’ll check with you before changing anything.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 max-lg:justify-center">
                  {STARTERS.slice(0, 3).map((s) => (
                    <SuggestionPill key={s} text={s} onAsk={ask} />
                  ))}
                </div>
              </div>
            ) : (
              <ol className="flex flex-col gap-5">
                {list.map((m) => (
                  <li key={m.id}>
                    {m.role === 'user' ? (
                      <div className="ml-auto flex max-w-[85%] flex-col items-end gap-1.5">
                        {m.attachments?.length ? (
                          <div className="flex flex-wrap justify-end gap-2">
                            {m.attachments.map((f) => (
                              <AttachmentChip key={f.id} file={f} />
                            ))}
                          </div>
                        ) : null}
                        {m.text ? (
                          <p className="w-fit whitespace-pre-wrap rounded-2xl rounded-br-md bg-brand-btn px-3.5 py-2 text-[0.9375rem] leading-relaxed text-white">
                            {m.text}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <AssistantBubble
                        m={m}
                        onAsk={ask}
                        onConfirm={() => {
                          const result = m.reply!.action!.run()
                          patch(m.id, { action: 'done' })
                          push({ role: 'assistant', reply: result })
                        }}
                        onCancel={() => {
                          patch(m.id, { action: 'cancelled' })
                          push({ role: 'assistant', reply: { text: 'Okay, I’ve left it as it was.' } })
                        }}
                      />
                    )}
                  </li>
                ))}
                {thinking ? <ThinkingLine /> : null}
              </ol>
            )}
            </div>
          </div>

          <form
            onSubmit={submit}
            className="px-3 pb-2.5 pt-3 max-lg:mx-auto max-lg:w-full max-lg:max-w-3xl max-lg:px-6 max-lg:pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            {/* ChatGPT-style composer: files sit above the text, tools below. */}
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn(
                'rounded-[1.75rem] border bg-surface p-2 shadow-[0_0.25rem_1rem_-0.5rem_rgb(0_0_0/0.12)] transition-colors focus-within:border-brand-btn/60',
                dragging ? 'border-brand-btn bg-brand-soft' : 'border-line-strong',
              )}
            >
              {files.length ? (
                <div className="flex flex-wrap gap-2 px-1.5 pb-1 pt-1.5">
                  {files.map((f) => (
                    <AttachmentChip key={f.id} file={f} onRemove={() => detach(f.id)} />
                  ))}
                </div>
              ) : null}
              <textarea
                ref={input}
                rows={1}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value)
                  const el = e.target
                  el.style.height = 'auto'
                  el.style.height = `${Math.min(el.scrollHeight, 140)}px`
                  // Scroll only once it has grown to its tallest.
                  el.style.overflowY = el.scrollHeight > el.clientHeight + 1 ? 'auto' : 'hidden'
                }}
                onKeyDown={onKeyDown}
                onPaste={onPaste}
                aria-label="Message EduOS AI"
                maxLength={MAX_MESSAGE}
                placeholder={dragging ? 'Drop to attach' : 'Ask or tell EduOS what to do…'}
                className="hover-scroll block max-h-[8.75rem] min-h-7 w-full resize-none overflow-y-hidden bg-transparent px-2.5 pb-1 pt-1.5 text-[0.9375rem] leading-6 text-ink outline-none placeholder:text-muted"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-0.5">
                  {ATTACH_BUTTONS.map(({ picker: kind, title, icon: Icon, tone }) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => openPicker(kind)}
                      aria-label={title}
                      title={title}
                      className="grid size-9 place-items-center rounded-full transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
                    >
                      <Icon className={cn('size-[1.125rem]', tone)} aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <input
                  ref={picker}
                  type="file"
                  multiple
                  hidden
                  onChange={(e) => {
                    void attach([...(e.target.files ?? [])])
                    e.target.value = ''
                  }}
                />
                <button
                  type="submit"
                  disabled={(!draft.trim() && !files.length) || thinking}
                  aria-label="Send"
                  className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-btn text-white transition-colors hover:bg-brand-deep disabled:bg-line-strong disabled:text-muted focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/25"
                >
                  <ArrowUp className="size-[1.125rem]" strokeWidth={2.5} aria-hidden="true" />
                </button>
              </div>
            </div>
            {fileError ? (
              <p role="alert" className="mt-1.5 px-2 text-xs text-danger">
                {fileError}
              </p>
            ) : null}
            <p className="mt-1.5 text-center text-[0.6875rem] text-muted">
              Preview on this device's data. Changes need your OK.
            </p>
          </form>
        </aside>
      ) : null}
    </>
  )
}
