// BoardOS layout pieces, laid out the way 3D editing apps organise a screen:
// areas with a slim header strip, a work surface (the "viewport"), and a
// sidebar of collapsible panels for settings. Neutral greys keep the
// attention on the lesson; yellow marks what is active.
//
// Sizes stay touch-friendly (36px and up): this runs on classroom boards.
import { ChevronDown, X } from 'lucide-react'
import { useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { cn } from '@/lib/utils'

// Colours come from the EduOS palette as theme tokens (index.css): b-app
// between areas, b-bar for the top and status bars, b-work for work
// surfaces, b-side for sidebars and area headers, b-phead over b-panel for
// panels, b-field for text fields. b-hi (EduOS green) marks what is active.
// Light by default; .boardos-dark swaps in the dark set.

/** A work area: a slim header strip over its content. */
export function Area({
  title,
  icon,
  tools,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode
  icon?: ReactNode
  /** Controls on the right of the header strip. */
  tools?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md bg-b-work', className)}>
      {title || tools ? (
        <header className="flex h-11 shrink-0 items-center gap-2 border-b border-b-shade/40 bg-b-side px-2.5">
          {icon ? <span className="text-b-ink/55">{icon}</span> : null}
          {title ? <span className="min-w-0 truncate text-sm font-semibold text-b-ink/80">{title}</span> : null}
          <div className="ml-auto flex items-center gap-1">{tools}</div>
        </header>
      ) : null}
      <div className={cn('relative min-h-0 flex-1', bodyClassName)}>{children}</div>
    </section>
  )
}

/** The settings sidebar beside a work area. */
export function Sidebar({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <aside className={cn('flex w-[23rem] shrink-0 flex-col overflow-hidden rounded-md bg-b-side max-lg:w-full', className)}>
      <header className="flex h-11 shrink-0 items-center border-b border-b-shade/40 px-3 text-sm font-semibold text-b-ink/80">
        {title}
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-1.5">{children}</div>
    </aside>
  )
}

/** A collapsible group of settings, open unless told otherwise. */
export function Panel({
  title,
  children,
  open = true,
  className,
  grow,
}: {
  title: ReactNode
  children: ReactNode
  open?: boolean
  className?: string
  /** Take the leftover height (for a list that scrolls). */
  grow?: boolean
}) {
  return (
    <details open={open} className={cn('group shrink-0 overflow-hidden rounded-md bg-b-panel', grow && 'flex min-h-0 flex-1 flex-col open:shrink', className)}>
      <summary className="flex h-10 cursor-pointer list-none items-center gap-2 bg-b-phead px-2.5 text-sm font-semibold text-b-ink/85 select-none hover:bg-b-phover [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 -rotate-90 text-b-ink/50 transition-transform group-open:rotate-0" aria-hidden="true" />
        {title}
      </summary>
      <div className={cn('flex flex-col gap-3 p-3', grow && 'min-h-0 flex-1 overflow-y-auto')}>{children}</div>
    </details>
  )
}

/** A row of options where one is chosen, like a mode switch in a header strip. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T
  options: readonly (readonly [T, string] | readonly [T, string, boolean])[]
  onChange: (v: T) => void
  label: string
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cn('flex rounded-md bg-b-field p-0.5', className)}>
      {options.map(([v, text, disabled]) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          disabled={disabled}
          onClick={() => onChange(v)}
          className={cn(
            'h-9 flex-1 whitespace-nowrap rounded px-3 text-sm font-semibold text-b-ink/65 hover:text-b-ink disabled:opacity-30',
            value === v && 'bg-b-chip text-b-ink shadow-[inset_0_-2px_0_var(--b-hi)]',
          )}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

/** A small square button for a header strip or a floating tool column. */
export function IconButton({
  label,
  onClick,
  active,
  children,
  className,
}: {
  label: string
  onClick: () => void
  active?: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'grid size-9 place-items-center rounded-md text-b-ink/70 hover:bg-b-ink/10 hover:text-b-ink',
        active && 'bg-b-hi/15 text-b-hi hover:bg-b-hi/20 hover:text-b-hi',
        className,
      )}
    >
      {children}
    </button>
  )
}

/** What the tapped part is, with the maths worked out. */
export function PartCard({
  info,
  onClose,
  className,
  moving,
}: {
  info: { title: string; what: string; lines: { label: string; value: string; working?: string }[]; hint?: string }
  onClose: () => void
  /** To place it elsewhere, e.g. "left-auto right-3". */
  className?: string
  /** Numbers that change every frame: don't read each change aloud. */
  moving?: boolean
}) {
  return (
    <section
      aria-live={moving ? 'off' : 'polite'}
      className={cn(
        'absolute bottom-3 left-3 flex max-h-[calc(100%-1.5rem)] w-[min(27rem,calc(100%-1.5rem))] flex-col overflow-hidden rounded-md border border-b-ink/10 bg-b-field/95 shadow-2xl',
        className,
      )}
    >
      <header className="flex items-start gap-3 border-b border-b-ink/10 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-xl text-b-hi">{info.title}</h3>
          <p className="text-sm text-b-ink/65">{info.what}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-md text-b-ink/60 hover:bg-b-ink/10 hover:text-b-ink">
          <X className="size-4" />
        </button>
      </header>
      <dl className="min-h-0 flex-1 divide-y divide-b-ink/5 overflow-y-auto px-4">
        {info.lines.map((l, i) => (
          <div key={i} className="py-2.5">
            <dt className="text-[0.8125rem] font-medium text-b-ink/55">{l.label}</dt>
            <dd className="text-lg font-semibold text-b-ink">{l.value}</dd>
            {l.working ? <dd className="mt-0.5 font-mono text-[0.8125rem] leading-snug text-b-hint/85">{l.working}</dd> : null}
          </div>
        ))}
      </dl>
      {info.hint ? <p className="border-t border-b-ink/10 px-4 py-2 text-[0.8125rem] text-b-ink/55">{info.hint}</p> : null}
    </section>
  )
}

/** A number box that takes effect on Enter or when you leave it, kept within range. */
export function NumField({
  label,
  value,
  min,
  max,
  step,
  onCommit,
}: {
  label: string
  value: number
  min: number
  max: number
  step: number
  onCommit: (v: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft === null) return
    const v = Number(draft)
    if (Number.isFinite(v)) onCommit(Math.min(max, Math.max(min, v)))
    setDraft(null)
  }
  return (
    <label className="flex flex-col gap-1 rounded-md bg-b-shade/25 px-2.5 py-1.5 text-xs text-b-ink/60">
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={draft ?? String(Math.round(value * 100) / 100)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === 'Enter') commit()
        }}
        className="w-full bg-transparent font-mono text-base text-b-ink focus:outline-none"
      />
    </label>
  )
}
