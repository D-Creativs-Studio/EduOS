import * as RadioGroup from '@radix-ui/react-radio-group'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Plus } from 'lucide-react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  EmptyState,
  FilterChips,
  PageHeader,
  TextLink,
  initialsOf,
} from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { VerificationGate } from '@/components/app/verification-lock'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select'
import { useOnboarding } from '@/features/onboarding/state'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { lockPageScroll } from '@/lib/scroll-lock'
import { AUDIENCES, THREADS } from './data'
import type { Thread, ThreadType } from './data'

type Filter = 'all' | ThreadType

const TAG: Record<ThreadType, string> = {
  Announcement: 'bg-[#E6ECF7] text-[#1E3A6E]',
  Parent: 'bg-[#FBE6D6] text-[#8A3A0A]',
  Staff: 'bg-brand-soft text-brand-btn',
  Automated: 'bg-head text-ink-soft',
}
const tagLabel = (t: ThreadType) => (t === 'Automated' ? 'Workflow' : t)

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'Announcement', label: 'Announcements' },
  { id: 'Parent', label: 'Parents' },
  { id: 'Staff', label: 'Staff' },
  { id: 'Automated', label: 'Sent by workflows' },
]

const DEFAULT_BODY =
  'Dear parents, First term ends on Tuesday 8 December. Report cards will be on the parent portal from Friday. Second term resumes on Monday 12 January 2027.'

export function MessagesPage() {
  usePageTitle('Messages')
  const notify = useNotify()
  const { state } = useOnboarding()
  const school = state.account.schoolName || 'your school'
  const [params, setParams] = useSearchParams()

  const [threads, setThreads] = useState<Thread[]>(THREADS)
  const [filter, setFilter] = useState<Filter>('all')
  const navigate = useNavigate()
  const location = useLocation()
  const [selectedId, setSelectedId] = useState(params.get('thread') ?? 't1')
  const [read, setRead] = useState<Set<string>>(() => new Set(['t1']))
  const [composing, setComposing] = useState(params.get('compose') === '1')
  const [draft, setDraft] = useState('')

  // Below desktop width the list and the conversation are separate pages:
  // ?thread=<id> (or composing) shows the conversation full screen.
  const wide = useWide()
  const pageOpen = !wide && (params.has('thread') || composing)
  // Desktop: the page itself never scrolls. The chat stays put and only the
  // conversation list scrolls, inside its card.
  useEffect(() => {
    if (!wide) return
    const release = lockPageScroll()
    window.scrollTo(0, 0)
    return release
  }, [wide])
  useEffect(() => {
    if (!pageOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [pageOpen])

  const list = threads.filter((t) => filter === 'all' || t.type === filter)
  const current = threads.find((t) => t.id === selectedId) ?? threads[0]
  const fill = (text: string) => text.replaceAll('{school}', school)

  // Open each conversation at its latest message, and follow new replies.
  const thread = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = thread.current
    if (el) el.scrollTop = el.scrollHeight
  }, [current.id, current.messages.length, composing])

  function open(id: string) {
    setSelectedId(id)
    setComposing(false)
    setRead((cur) => new Set(cur).add(id))
    // A history entry on phones, so the back button returns to the list.
    setParams({ thread: id }, { replace: wide, state: { fromList: true } })
  }

  function backToList() {
    if ((location.state as { fromList?: boolean } | null)?.fromList) navigate(-1)
    else setParams({}, { replace: true })
  }

  function reply(e: FormEvent) {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    setThreads((cur) =>
      cur.map((t) =>
        t.id === current.id
          ? {
              ...t,
              when: 'Now',
              messages: [
                ...t.messages,
                { from: 'me', text, meta: 'You · just now' },
              ],
            }
          : t,
      ),
    )
    setDraft('')
  }

  const filterOptions = FILTERS.map((f) => ({
    id: f.id,
    label: f.label,
    count: threads.filter((t) => f.id === 'all' || t.type === f.id).length,
  }))

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      {wide ? null : (
        <PageHeader
          title="Messages"
          subtitle="Announcements, parent and staff chats, and everything the workflows sent"
          actions={
            <>
              {/* Phones: a dropdown beside the button instead of the chips. */}
              <SelectField
                label="Show"
                className="min-w-0 flex-1 sm:hidden [&>label]:sr-only"
                value={filter}
                onValueChange={(v) => setFilter(v as Filter)}
                options={filterOptions.map((f) => ({
                  value: f.id,
                  label: `${f.id === 'all' ? 'All messages' : f.label} · ${f.count}`,
                }))}
              />
              <VerificationGate variant="primary" label="New announcement">
                <Button onClick={() => setComposing(true)}>New announcement</Button>
              </VerificationGate>
            </>
          }
        />
      )}
      {wide ? null : (
        <div className="hidden sm:block">
          <FilterChips
            label="Filter messages"
            value={filter}
            onChange={setFilter}
            options={filterOptions}
          />
        </div>
      )}

      <div
        className={cn(
          wide
            ? // Fills the screen under the top bar (4.5625rem), the page's top
              // padding (1.75rem) and a 1.5rem gap at the bottom.
              'grid h-[calc(100svh-7.8125rem)] min-h-[28rem] grid-cols-[minmax(18rem,2fr)_minmax(0,3fr)] gap-5'
            : 'flex min-h-[35rem] flex-wrap items-stretch gap-5 phone:gap-4',
        )}
      >
        <section
          aria-label="Conversations"
          className={cn(
            'min-w-0 flex-[2_1_22.5rem] flex-col overflow-hidden rounded-2xl border border-line bg-surface',
            pageOpen ? 'hidden' : 'flex',
          )}
        >
          {wide ? (
            // The tour's Messages step highlights this (the page header is
            // hidden on desktop).
            <div
              data-tour="page-actions"
              className="flex shrink-0 flex-col gap-3 border-b border-line-soft px-[1.125rem] py-3.5"
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-[1.25rem] text-ink">Conversations</h2>
                <VerificationGate variant="primary" size="sm" label="New announcement">
                  <Button size="sm" onClick={() => setComposing(true)}>
                    <Plus className="size-4" aria-hidden="true" />
                    New announcement
                  </Button>
                </VerificationGate>
              </div>
              <FilterChips
                label="Filter messages"
                value={filter}
                onChange={setFilter}
                options={filterOptions}
                className="gap-1.5 [&>button]:min-h-8 [&>button]:px-3 [&>button]:text-[0.8125rem]"
              />
            </div>
          ) : null}
          <div className={cn(wide && 'min-h-0 flex-1 overflow-y-auto')}>
          {list.length === 0 ? (
            <EmptyState
              bare
              illustration="messages"
              title="No messages yet"
              body="Send a note to a class, a parent or the whole school."
              action={
                <VerificationGate variant="primary" label="New message">
                  <Button onClick={() => setComposing(true)}>New message</Button>
                </VerificationGate>
              }
            />
          ) : null}
          {list.map((t) => {
            const on = t.id === current.id && !composing && wide
            const last = t.messages[t.messages.length - 1]
            const unread = t.unread && !read.has(t.id)
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => open(t.id)}
                className={cn(
                  'flex w-full items-start gap-3 border-b border-line-soft px-[1.125rem] py-3.5 text-left text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-btn/20',
                  on
                    ? 'bg-brand-soft/60 shadow-[inset_0.25rem_0_0_var(--brand-btn)]'
                    : 'bg-surface hover:bg-canvas',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'grid size-10 shrink-0 place-items-center rounded-full text-[0.8125rem] font-bold',
                    TAG[t.type],
                  )}
                >
                  {initialsOf(t.title)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2">
                    <span
                      className={cn(
                        'truncate text-[0.9375rem]',
                        unread ? 'font-bold' : 'font-semibold',
                      )}
                    >
                      {t.title}
                      {unread ? (
                        <span className="sr-only"> (unread)</span>
                      ) : null}
                    </span>
                    <span className="whitespace-nowrap text-xs text-muted">
                      {t.when}
                    </span>
                  </span>
                  <span className="mt-0.5 block truncate text-[0.8125rem] text-ink-soft">
                    {fill(last.text)}
                  </span>
                  <span
                    className={cn(
                      'mt-1.5 inline-block rounded-full px-2 py-0.5 text-[0.6875rem] font-bold',
                      TAG[t.type],
                    )}
                  >
                    {tagLabel(t.type)}
                  </span>
                </span>
              </button>
            )
          })}
          </div>
        </section>

        <section
          aria-label={composing ? 'New announcement' : current.title}
          className={cn(
            'min-w-0 flex-[3_1_33.75rem] flex-col bg-surface',
            wide
              ? cn(
                  // Desktop: fixed in place. Messages scroll inside it and the
                  // reply box stays put; a long composer scrolls inside too.
                  'flex min-h-0 rounded-2xl border border-line',
                  composing ? 'overflow-y-auto' : 'overflow-hidden',
                )
              : pageOpen
                ? // Its own page on phones and tablets, over the app chrome.
                  'animate-fade fixed inset-0 z-50 flex overflow-y-auto pt-[env(safe-area-inset-top)]'
                : 'hidden',
          )}
        >
          {composing ? (
            <Composer
              initialText={params.get('text') ?? undefined}
              onCancel={() => {
                setComposing(false)
                if (params.has('compose')) setParams({}, { replace: true })
              }}
              onSend={(text, reach, channels) => {
                const id = `a${Date.now()}`
                setThreads((cur) => [
                  {
                    id,
                    type: 'Announcement',
                    title: text.split(/[.,]/)[0].slice(0, 40) || 'Announcement',
                    when: 'Now',
                    canReply: false,
                    sub: `Sent to ${reach}`,
                    messages: [
                      {
                        from: 'me',
                        text,
                        meta: `You · ${['In-app', ...channels].join(', ')} · just now`,
                      },
                    ],
                  },
                  ...cur,
                ])
                setSelectedId(id)
                setComposing(false)
                setParams({ thread: id }, { replace: true })
                notify('Announcement sent', `On its way to ${reach}.`)
              }}
            />
          ) : (
            <>
              <div className="sticky top-0 z-[1] flex items-center justify-between gap-3 border-b border-line-soft bg-surface px-3 py-3 sm:px-6 lg:static lg:py-[1.125rem]">
                {wide ? null : (
                  <button
                    type="button"
                    onClick={backToList}
                    aria-label="Back to messages"
                    className="grid size-11 shrink-0 place-items-center rounded-full text-ink hover:bg-canvas focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
                  >
                    <ArrowLeft className="size-5" aria-hidden="true" />
                  </button>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-display text-[1.25rem] text-ink lg:text-[1.375rem]">
                    {current.title}
                  </h2>
                  <p className="mt-0.5 truncate text-sm text-muted">{current.sub}</p>
                </div>
                <span
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-1 text-xs font-bold',
                    TAG[current.type],
                  )}
                >
                  {tagLabel(current.type)}
                </span>
              </div>
              <ol
                ref={thread}
                aria-label="Messages in this conversation"
                className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto bg-[#FBFAF7] px-4 py-5 phone:py-4 sm:px-6"
              >
                {current.messages.map((m, i) => (
                  <li
                    key={i}
                    className={cn(
                      'flex flex-col',
                      m.from === 'me' ? 'items-end' : 'items-start',
                    )}
                  >
                    <p
                      className={cn(
                        'max-w-[78%] whitespace-pre-line rounded-[0.875rem] px-3.5 py-3 text-[0.9375rem] leading-relaxed',
                        m.from === 'me'
                          ? 'bg-brand-btn text-white'
                          : 'border border-line bg-surface text-ink',
                      )}
                    >
                      {fill(m.text)}
                    </p>
                    <span className="mt-1 text-xs text-muted">{m.meta}</span>
                  </li>
                ))}
              </ol>
              {current.canReply ? (
                <form
                  onSubmit={reply}
                  className="sticky bottom-0 flex gap-2.5 border-t border-line-soft bg-surface px-[1.125rem] pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 lg:static"
                >
                  <input
                    aria-label="Write a reply"
                    placeholder="Write a reply"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    className="min-h-11 min-w-0 flex-1 rounded-[0.625rem] border border-line-strong px-3.5 text-[0.9375rem] outline-none focus:border-brand-btn focus:ring-4 focus:ring-brand-btn/15"
                  />
                  <Button type="submit" disabled={!draft.trim()}>
                    Send
                  </Button>
                </form>
              ) : null}
              {current.type === 'Automated' ? (
                <p className="border-t border-line-soft px-6 phone:px-4 py-3.5 text-sm text-ink-soft">
                  Sent by the <strong>{current.flow}</strong> workflow. Replies
                  from parents come to the bursar.{' '}
                  <TextLink to="/app/workflows">Edit the workflow</TextLink>
                </p>
              ) : null}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

function Composer({
  initialText,
  onCancel,
  onSend,
}: {
  /** Pre-filled text, e.g. a draft from the assistant. */
  initialText?: string
  onCancel: () => void
  onSend: (text: string, reach: string, channels: string[]) => void
}) {
  const notify = useNotify()
  const [audience, setAudience] =
    useState<(typeof AUDIENCES)[number]['id']>('parents')
  const [sms, setSms] = useState(true)
  const [whatsapp, setWhatsapp] = useState(true)
  const [body, setBody] = useState(initialText || DEFAULT_BODY)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])

  const a = AUDIENCES.find((x) => x.id === audience)!
  const channels = [sms && 'SMS', whatsapp && 'WhatsApp'].filter(
    Boolean,
  ) as string[]

  return (
    <form
      className="flex flex-col gap-4 px-[1.625rem] py-[1.375rem]"
      onSubmit={(e) => {
        e.preventDefault()
        if (body.trim()) onSend(body.trim(), a.reach.toLowerCase(), channels)
      }}
    >
      <h2
        ref={heading}
        tabIndex={-1}
        className="font-display text-2xl text-ink outline-none"
      >
        New announcement
      </h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[0.9375rem] font-medium">Send to</legend>
        <RadioGroup.Root
          aria-label="Audience"
          value={audience}
          onValueChange={(v) => setAudience(v as typeof audience)}
          className="flex flex-wrap gap-2"
        >
          {AUDIENCES.map((x) => (
            <RadioGroup.Item
              key={x.id}
              value={x.id}
              className="min-h-10 rounded-full border border-line-strong bg-surface px-3.5 text-sm font-semibold text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20 data-[state=checked]:border-brand-btn data-[state=checked]:bg-brand-btn data-[state=checked]:text-white"
            >
              {x.label}
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[0.9375rem] font-medium">Also send by</legend>
        <div className="flex flex-wrap gap-4 text-[0.9375rem]">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={sms}
              onChange={() => setSms(!sms)}
              className="size-5 accent-[var(--brand-btn)]"
            />
            SMS
          </label>
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={whatsapp}
              onChange={() => setWhatsapp(!whatsapp)}
              className="size-5 accent-[var(--brand-btn)]"
            />
            WhatsApp
          </label>
        </div>
        <p className="text-[0.8125rem] text-muted">
          Everyone always gets it in the EduOS app. SMS and WhatsApp reach
          parents who don’t open the app.
        </p>
      </fieldset>
      <label className="flex flex-col gap-2 text-[0.9375rem] font-medium">
        Message
        <textarea
          rows={6}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="resize-y rounded-[0.625rem] border border-line-strong px-3.5 py-3 text-[0.9375rem] font-normal leading-relaxed outline-none focus:border-brand-btn focus:ring-4 focus:ring-brand-btn/15"
        />
        <span className="text-[0.8125rem] font-normal text-muted">
          {a.reach} · in the app
          {channels.length ? ` and by ${channels.join(' and ')}` : ''}
        </span>
      </label>
      <div className="flex flex-wrap justify-end gap-2.5">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            notify('Scheduled', 'It will go out tomorrow at 7:00am.')
          }
        >
          Schedule
        </Button>
        <Button type="submit" disabled={!body.trim()}>
          Send now
        </Button>
      </div>
    </form>
  )
}

/** True at desktop width, where the list and conversation sit side by side. */
function useWide() {
  const query = '(min-width: 64rem)'
  const [wide, setWide] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}
