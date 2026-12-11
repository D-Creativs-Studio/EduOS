// Building blocks shared by every signed-in EduOS screen.
// Matches the "EduOS Screens" design canvas: cream ground, white cards with a
// warm border, Fraunces headings, brand-coloured primary actions.
import * as Tabs from '@radix-ui/react-tabs'
import { useEffect, useRef, useState } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { shellTitle } from '@/lib/nav'
import { BLOCKED_SEARCH, cleanInput, looksLikeAttack } from '@/lib/safe-input'
import { cn } from '@/lib/utils'
import { EmptyIllustration } from './empty-illustrations'
import type { EmptyKind } from './empty-illustrations'

/* ---------- Page header ---------- */

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
}: {
  title: ReactNode
  subtitle?: ReactNode
  eyebrow?: ReactNode
  actions?: ReactNode
}) {
  // The top bar already shows this page's name from tablet up.
  const { pathname } = useLocation()
  const inBar = typeof title === 'string' && title === shellTitle(pathname)
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <p className="text-[0.9375rem] text-muted">{eyebrow}</p> : null}
        <h1
          className={cn(
            'font-display text-[2rem] leading-[1.1] text-ink sm:text-[2.5rem]',
            eyebrow && 'mt-1.5',
            inBar && 'sm:hidden',
          )}
        >
          {title}
        </h1>
        {subtitle ? (
          <p className={cn('mt-1.5 text-[0.9375rem] text-muted', inBar && 'sm:mt-0')}>{subtitle}</p>
        ) : null}
      </div>
      {actions ? (
        <div data-tour="page-actions" className="flex flex-wrap items-center gap-2.5 max-sm:w-full">{actions}</div>
      ) : null}
    </div>
  )
}

/* ---------- Stat tiles ---------- */

export type Tone = 'ink' | 'brand' | 'owe' | 'warn' | 'muted'

const toneText: Record<Tone, string> = {
  ink: 'text-ink',
  brand: 'text-brand-btn',
  owe: 'text-owe',
  warn: 'text-[#8A3A0A]',
  muted: 'text-muted',
}

export function StatGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{children}</div>
  )
}

export function StatTile({
  label,
  value,
  note,
  valueTone = 'ink',
  noteTone = 'muted',
}: {
  label: ReactNode
  value: ReactNode
  note?: ReactNode
  valueTone?: Tone
  noteTone?: Tone
}) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-line bg-surface px-5 phone:px-4 py-4">
      <p className="text-sm text-muted">{label}</p>
      <p
        className={cn(
          'font-display text-[1.75rem] leading-[1.15] tabular-nums sm:text-[2rem]',
          toneText[valueTone],
        )}
      >
        {value}
      </p>
      {note ? (
        <p
          className={cn(
            'text-[0.8125rem]',
            noteTone === 'muted' ? 'text-muted' : 'font-semibold',
            noteTone !== 'muted' && toneText[noteTone],
          )}
        >
          {note}
        </p>
      ) : null}
    </div>
  )
}

/* ---------- Cards ---------- */

export function Card({
  className,
  ...props
}: ComponentProps<'section'>) {
  return (
    <section
      className={cn(
        'flex min-w-0 flex-col rounded-2xl border border-line bg-surface px-6 phone:px-4 py-5 phone:py-4',
        className,
      )}
      {...props}
    />
  )
}

export function CardHeader({
  title,
  action,
  className,
}: {
  title: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'mb-2 flex flex-wrap items-baseline justify-between gap-3',
        className,
      )}
    >
      <h2 className="font-display text-xl text-ink">{title}</h2>
      {action}
    </div>
  )
}

export function TextLink({
  to,
  children,
  className,
}: {
  to: string
  children: ReactNode
  className?: string
}) {
  return (
    <Link
      to={to}
      className={cn(
        'text-sm font-semibold text-brand-btn underline-offset-4 hover:text-brand-deep hover:underline',
        className,
      )}
    >
      {children}
    </Link>
  )
}

/** Rows inside a card, separated by hairlines. */
export function CardRow({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 border-t border-line-soft py-3',
        className,
      )}
      {...props}
    />
  )
}

/* ---------- Badges & pills ---------- */

export function CountBadge({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full bg-alert px-2 py-px text-xs font-bold text-white tabular-nums">
      {children}
    </span>
  )
}

export type PillTone = 'green' | 'amber' | 'red' | 'grey' | 'brand'

const pillTone: Record<PillTone, string> = {
  green: 'bg-[#DDF3E9] text-[#08513A]',
  amber: 'bg-[#FCEBD4] text-[#8A4B08]',
  red: 'bg-[#FDE3E0] text-[#8A1C12]',
  grey: 'bg-[#EEF0ED] text-ink-soft',
  brand: 'bg-brand-soft text-brand-btn',
}

export function Pill({
  tone = 'grey',
  children,
  className,
}: {
  tone?: PillTone
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold',
        pillTone[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

/* ---------- Progress ---------- */

export function Bar({
  value,
  className,
  fill = 'bg-brand-btn',
  label,
}: {
  /** 0–100 */
  value: number
  className?: string
  fill?: string
  label?: string
}) {
  const pct = Math.max(0, Math.min(100, value))
  return (
    <div
      role={label ? 'progressbar' : undefined}
      aria-label={label}
      aria-valuenow={label ? Math.round(pct) : undefined}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      className={cn('h-2 overflow-hidden rounded-full bg-track', className)}
    >
      <div
        className={cn('h-full rounded-full transition-[width]', fill)}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

/* ---------- Filter chips (Radix Tabs list) ---------- */

export interface ChipOption<T extends string> {
  id: T
  label: ReactNode
  count?: number | string
}

export function FilterChips<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T
  onChange: (value: T) => void
  options: readonly ChipOption<T>[]
  label: string
  className?: string
}) {
  return (
    <Tabs.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <Tabs.List
        aria-label={label}
        className={cn('flex flex-wrap gap-2', className)}
      >
        {options.map((option) => (
          <Tabs.Trigger
            key={option.id}
            value={option.id}
            className="min-h-10 rounded-full border border-line-strong bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-btn/40 data-[state=active]:border-brand-btn data-[state=active]:bg-brand-btn data-[state=active]:text-white"
          >
            {option.label}
            {option.count !== undefined ? (
              <span className="ml-1.5 font-medium opacity-75">
                {option.count}
              </span>
            ) : null}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </Tabs.Root>
  )
}

/** Underlined tabs, for switching between views of a page. */
export function UnderlineTabs<T extends string>({
  value,
  onChange,
  options,
  label,
  baseline = true,
}: {
  value: T
  onChange: (value: T) => void
  options: readonly ChipOption<T>[]
  label: string
  /** Draw the hairline under the tabs. Turn off when a card edge already does. */
  baseline?: boolean
}) {
  const listRef = useRef<HTMLDivElement>(null)
  // Which sides have tabs hidden off-screen, so we can fade those edges.
  const [more, setMore] = useState({ left: false, right: false })

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const check = () =>
      setMore({
        left: list.scrollLeft > 2,
        right: list.scrollLeft + list.clientWidth < list.scrollWidth - 2,
      })
    check()
    list.addEventListener('scroll', check, { passive: true })
    const ro = new ResizeObserver(check)
    ro.observe(list)
    return () => {
      list.removeEventListener('scroll', check)
      ro.disconnect()
    }
  }, [])

  // Keep the selected tab fully in view (sideways only, never the page).
  useEffect(() => {
    const list = listRef.current
    const tab = list?.querySelector<HTMLElement>('[data-state="active"]')
    if (!list || !tab) return
    const pad = 24
    if (tab.offsetLeft - pad < list.scrollLeft) {
      list.scrollTo({ left: tab.offsetLeft - pad, behavior: 'smooth' })
    } else if (tab.offsetLeft + tab.offsetWidth + pad > list.scrollLeft + list.clientWidth) {
      list.scrollTo({ left: tab.offsetLeft + tab.offsetWidth + pad - list.clientWidth, behavior: 'smooth' })
    }
  }, [value])

  const fade = 28
  const mask =
    more.left || more.right
      ? `linear-gradient(to right, ${more.left ? 'transparent' : '#000'} 0, #000 ${more.left ? fade : 0}px, #000 calc(100% - ${more.right ? fade : 0}px), ${more.right ? 'transparent' : '#000'} 100%)`
      : undefined

  return (
    <Tabs.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <Tabs.List
        ref={listRef}
        aria-label={label}
        style={{ maskImage: mask, WebkitMaskImage: mask }}
        className={cn(
          // Scrolls sideways on narrow screens, without a visible scrollbar;
          // the faded edge shows there's more.
          'relative flex touch-pan-x gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          baseline && 'shadow-[inset_0_-0.0625rem_0_var(--color-line)]',
        )}
      >
        {options.map((option) => (
          <Tabs.Trigger
            key={option.id}
            value={option.id}
            className="min-h-11 shrink-0 whitespace-nowrap border-b-2 border-transparent px-3 text-[0.9375rem] font-semibold text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-btn/40 data-[state=active]:border-brand-btn data-[state=active]:text-ink"
          >
            {option.label}
            {option.count !== undefined ? (
              <span className="ml-1.5 font-medium text-muted">
                {option.count}
              </span>
            ) : null}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </Tabs.Root>
  )
}

/* ---------- Tables ---------- */

export function TableCard({
  children,
  minWidth = 720,
  className,
}: {
  children: ReactNode
  minWidth?: number
  className?: string
}) {
  return (
    <div
      className={cn(
        'relative overflow-x-auto rounded-2xl border border-line bg-surface',
        className,
      )}
    >
      <table
        className="w-full border-collapse text-[0.9375rem]"
        style={{ minWidth }}
      >
        {children}
      </table>
    </div>
  )
}

export function Th({
  className,
  align,
  ...props
}: ComponentProps<'th'> & { align?: 'right' | 'center' }) {
  return (
    <th
      scope="col"
      className={cn(
        'bg-head px-3 py-3 text-left text-[0.8125rem] font-semibold text-ink-soft first:pl-5 last:pr-5',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
      {...props}
    />
  )
}

export function Td({
  className,
  align,
  ...props
}: ComponentProps<'td'> & { align?: 'right' | 'center' }) {
  return (
    <td
      className={cn(
        'px-3 py-3 align-middle first:pl-5 last:pr-5',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
      {...props}
    />
  )
}

export function Tr({ className, ...props }: ComponentProps<'tr'>) {
  return (
    <tr className={cn('border-t border-line-soft', className)} {...props} />
  )
}

/* ---------- Avatars ---------- */

const avatarTones = [
  'bg-[#DDF3E9] text-[#08513A]',
  'bg-[#FCEBD4] text-[#8A4B08]',
  'bg-[#E4E9F6] text-[#24396B]',
  'bg-[#F6E1E6] text-[#7A2234]',
  'bg-[#EEF0ED] text-ink-soft',
]

export function initialsOf(name: string) {
  return (
    name
      .replace(/^(Mr|Mrs|Miss|Ms|Dr)\.?\s+/i, '')
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || '?'
  )
}

export function Avatar({
  name,
  size = 'md',
}: {
  name: string
  size?: 'sm' | 'md'
}) {
  const tone =
    avatarTones[
      [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) %
        avatarTones.length
    ]
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-bold',
        size === 'sm' ? 'size-8 text-[0.6875rem]' : 'size-10 text-sm',
        tone,
      )}
    >
      {initialsOf(name)}
    </span>
  )
}

/* ---------- Search ---------- */

/** Longest search anyone needs; longer input is cut. */
const SEARCH_MAX = 100

export function SearchField({
  label,
  className,
  onChange,
  maxLength = SEARCH_MAX,
  ...props
}: ComponentProps<'input'> & { label: string }) {
  const [blocked, setBlocked] = useState(false)
  return (
    <label
      className={cn(
        'relative flex min-h-11 items-center gap-2.5 rounded-[0.625rem] border border-line-strong bg-surface px-3.5 text-muted focus-within:border-brand-btn focus-within:ring-4 focus-within:ring-brand-btn/15',
        blocked && 'border-danger focus-within:border-danger focus-within:ring-danger/15',
        className,
      )}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-4-4" />
      </svg>
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        maxLength={maxLength}
        aria-invalid={blocked || undefined}
        className="min-w-0 flex-1 bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-muted"
        {...props}
        onChange={(event) => {
          // Strip invisible characters; clear anything that is plainly an attack.
          const clean = cleanInput(event.target.value, maxLength)
          const attack = looksLikeAttack(clean)
          setBlocked(attack)
          event.target.value = attack ? '' : clean
          onChange?.(event)
        }}
      />
      {blocked ? (
        <span
          role="alert"
          className="absolute left-0 top-full z-10 mt-1 rounded-lg bg-danger px-2.5 py-1 text-xs font-semibold text-white shadow-panel"
        >
          {BLOCKED_SEARCH}
        </span>
      ) : null}
    </label>
  )
}

/* ---------- Empty state ---------- */

/**
 * One illustration, one line on why it's empty, one clear next step
 * (design: "Empty states" board). `bare` drops the card frame for use inside
 * a card or table that already has one.
 */
export function EmptyState({
  title,
  body,
  action,
  illustration,
  bare = false,
  className,
}: {
  title: ReactNode
  body?: ReactNode
  action?: ReactNode
  illustration?: EmptyKind
  bare?: boolean
  className?: string
}) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center gap-2.5 text-center',
        bare
          ? 'px-5 phone:px-4 py-8 phone:py-5'
          : 'rounded-2xl border border-line bg-surface px-6 phone:px-4 pb-6 phone:pb-4 pt-7',
        className,
      )}
    >
      {illustration ? (
        <EmptyIllustration kind={illustration} className="h-auto w-[12.5rem] max-w-full sm:w-[13.75rem]" />
      ) : null}
      <h2 className="mt-1.5 font-display text-[1.3125rem] leading-tight text-ink">{title}</h2>
      {body ? (
        <p className="max-w-[18.75rem] text-[0.9375rem] leading-relaxed text-ink-soft">{body}</p>
      ) : null}
      {action ? <div className="mt-1.5 flex flex-wrap justify-center gap-2.5">{action}</div> : null}
    </div>
  )
}
