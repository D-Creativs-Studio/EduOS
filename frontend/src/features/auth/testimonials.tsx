import { useEffect, useState } from 'react'
import { TESTIMONIALS, initialsOf } from '@/lib/testimonials'
import { cn } from '@/lib/utils'

// The sign-in panel shows the first three; the full list is on the landing page.
const QUOTES = TESTIMONIALS.slice(0, 3)

const ROTATE_MS = 6000

export function Testimonials() {
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reduced] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

  useEffect(() => {
    if (paused || reduced) return
    const t = window.setTimeout(() => setI((n) => (n + 1) % QUOTES.length), ROTATE_MS)
    return () => window.clearTimeout(t)
  }, [i, paused, reduced])

  const t = QUOTES[i]
  const initials = initialsOf(t.name)

  return (
    <section
      aria-roledescription="carousel"
      aria-label="What schools say"
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span
        aria-hidden="true"
        className="block font-display text-[5rem] leading-[0.6] text-[#7fbf9a]/40"
      >
        “
      </span>

      <figure key={i} className="animate-rise mt-4" aria-live="polite">
        <blockquote>
          <p className="font-display text-[1.6rem] leading-snug text-white/95 xl:text-[1.75rem]">
            {t.quote}
          </p>
        </blockquote>
        <figcaption className="mt-6 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-white/10 text-xs font-semibold text-white ring-1 ring-white/15">
            {initials}
          </span>
          <span>
            <span className="block text-sm font-semibold text-white">{t.name}</span>
            <span className="block text-xs text-white/50">{t.school}</span>
          </span>
        </figcaption>
      </figure>

      <div className="mt-8 flex items-center gap-2" role="group" aria-label="Choose a quote">
        {QUOTES.map((item, n) => (
          <button
            key={item.quote}
            type="button"
            aria-label={`Quote ${n + 1} of ${QUOTES.length}`}
            aria-current={n === i}
            onClick={() => setI(n)}
            className={cn(
              'h-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40',
              n === i ? 'w-8 bg-[#7fbf9a]' : 'w-1.5 bg-white/25 hover:bg-white/45',
            )}
          />
        ))}
      </div>
    </section>
  )
}
