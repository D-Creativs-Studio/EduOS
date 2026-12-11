import { ArrowRight } from 'lucide-react'
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { prefersReducedMotion, useInView } from './use-in-view'

/** Fades and lifts its children in when they scroll into view. */
export function Reveal({
  children,
  delay = 0,
  as: Tag = 'div',
  className,
}: {
  children: ReactNode
  delay?: number
  as?: ElementType
  className?: string
}) {
  const [ref, shown] = useInView<HTMLDivElement>()
  return (
    <Tag
      ref={ref}
      data-shown={shown}
      className={cn('lp-reveal', className)}
      style={{ '--lp-delay': `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  )
}

/** Counts up to `to` once visible. */
export function CountUp({
  to,
  prefix = '',
  suffix = '',
  decimals = 0,
  duration = 1600,
}: {
  to: number
  prefix?: string
  suffix?: string
  decimals?: number
  duration?: number
}) {
  const [ref, shown] = useInView<HTMLSpanElement>(0.5)
  const [reduced] = useState(prefersReducedMotion)
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!shown || reduced) return
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      setValue(to * (1 - (1 - t) ** 4))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [shown, reduced, to, duration])
  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {(reduced ? to : value).toLocaleString('en-NG', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      })}
      {suffix}
    </span>
  )
}

/** A card with a soft light that follows the pointer (spotlight card). */
export function SpotlightCard({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    el.style.setProperty('--x', `${e.clientX - r.left}px`)
    el.style.setProperty('--y', `${e.clientY - r.top}px`)
  }
  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      className={cn(
        'group/spot relative overflow-hidden rounded-3xl border border-line bg-surface shadow-card transition-[border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-brand-btn/30',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100"
        style={{
          background:
            'radial-gradient(420px circle at var(--x, 50%) var(--y, 50%), color-mix(in oklab, var(--color-brand-btn) 11%, transparent), transparent 65%)',
        }}
      />
      <div className="relative h-full">{children}</div>
    </div>
  )
}

/** Endless horizontal or vertical scroller. Children are rendered twice. */
export function Marquee({
  children,
  vertical = false,
  reverse = false,
  duration = 40,
  className,
  innerClassName,
}: {
  children: ReactNode
  vertical?: boolean
  reverse?: boolean
  duration?: number
  className?: string
  innerClassName?: string
}) {
  return (
    <div
      className={cn(
        'lp-marquee-host overflow-hidden',
        vertical ? 'lp-mask-y' : 'lp-mask-x',
        className,
      )}
    >
      <div
        className={cn(
          'flex w-max',
          vertical ? 'lp-marquee-y w-full flex-col' : 'lp-marquee',
          innerClassName,
        )}
        style={
          {
            '--lp-dur': `${duration}s`,
            animationDirection: reverse ? 'reverse' : undefined,
          } as CSSProperties
        }
      >
        <div className={cn('flex shrink-0', vertical && 'flex-col', innerClassName)}>
          {children}
        </div>
        <div
          aria-hidden="true"
          className={cn('flex shrink-0', vertical && 'flex-col', innerClassName)}
        >
          {children}
        </div>
      </div>
    </div>
  )
}

/** Primary call to action with a rotating glow on its border. */
export function ShimmerLink({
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
        'group relative inline-flex h-12 items-center justify-center overflow-hidden rounded-full p-px font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#7cf0b6]/40',
        className,
      )}
    >
      <span aria-hidden="true" className="lp-conic-border absolute inset-[-100%]" />
      <span className="relative inline-flex h-full w-full items-center gap-2 rounded-full bg-[#f3efe4] px-6 text-[0.9375rem] text-[#08271c] transition-colors group-hover:bg-white">
        {children}
        <ArrowRight
          className="size-4 transition-transform group-hover:translate-x-0.5"
          aria-hidden="true"
        />
      </span>
    </Link>
  )
}

export function SectionHeading({
  title,
  lead,
  className,
}: {
  title: ReactNode
  lead?: ReactNode
  className?: string
}) {
  return (
    <Reveal className={cn('mx-auto max-w-2xl text-center', className)}>
      <h2 className="font-display text-[2.1rem] leading-[1.06] text-ink sm:text-5xl">
        {title}
      </h2>
      {lead ? (
        <p className="mt-4 text-base leading-relaxed text-ink-soft sm:text-lg">{lead}</p>
      ) : null}
    </Reveal>
  )
}
