import { TESTIMONIALS, initialsOf, type Testimonial } from '@/lib/testimonials'
import { Marquee, Reveal, SectionHeading } from './primitives'

function Card({ t }: { t: Testimonial }) {
  return (
    <figure className="mb-4 rounded-3xl border border-line bg-surface p-6 shadow-card">
      <blockquote className="text-[0.9375rem] leading-relaxed text-ink">“{t.quote}”</blockquote>
      <figcaption className="mt-5 flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-btn">
          {initialsOf(t.name)}
        </span>
        <span>
          <span className="block text-sm font-semibold text-ink">{t.name}</span>
          <span className="block text-xs text-muted">{t.school}</span>
        </span>
      </figcaption>
    </figure>
  )
}

/** Three columns of quotes drifting upward at different speeds. */
export function LandingTestimonials() {
  const cols = [0, 1, 2].map((c) => TESTIMONIALS.filter((_, i) => i % 3 === c))
  return (
    <section className="relative overflow-hidden py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          title={
            <>
              Schools that stopped <span className="italic text-brand-btn">chasing paperwork.</span>
            </>
          }
          lead="Proprietors, principals, bursars and teachers on what changed once EduOS took over the routine work."
        />

        {/* Screen readers get the quotes once, as a plain list. */}
        <ul className="sr-only">
          {TESTIMONIALS.map((t) => (
            <li key={t.quote}>
              “{t.quote}” {t.name}, {t.school}
            </li>
          ))}
        </ul>

        <Reveal className="mt-14">
          <div aria-hidden="true" className="grid h-[38rem] gap-4 md:grid-cols-2 lg:grid-cols-3">
            {cols.map((col, c) => (
              <Marquee
                key={c}
                vertical
                duration={[38, 46, 42][c]}
                className={c === 1 ? 'hidden md:block' : c === 2 ? 'hidden lg:block' : undefined}
              >
                {col.map((t) => (
                  <Card key={t.quote} t={t} />
                ))}
              </Marquee>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  )
}
