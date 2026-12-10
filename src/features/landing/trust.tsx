import { Check, Lock, Wifi } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { EduosMark } from '@/components/brand/eduos-mark'
import { brandVars } from '@/lib/brand'
import { cn } from '@/lib/utils'
import { Reveal } from './primitives'

/* ---- 1. A phone taking the register (tap a name to toggle it) ---- */

const PUPILS = ['Adaeze N.', 'Chidera O.', 'Emeka U.', 'Ifeoma K.']

function PhoneArt() {
  const [absent, setAbsent] = useState<Record<string, boolean>>({ 'Emeka U.': true })
  const present = PUPILS.filter((p) => !absent[p]).length
  return (
    <div className="mx-auto w-[11.5rem] rounded-[1.75rem] border-[5px] border-[#18231e] bg-[#18231e] shadow-[0_24px_40px_-20px_rgb(0_0_0/0.45)]">
      <div className="overflow-hidden rounded-[1.35rem] bg-[#f7f4ee] text-[#18231e]">
        <div className="flex items-center justify-between px-3 pt-2 text-[0.5rem] font-semibold">
          <span>7:52</span>
          <span className="h-3 w-12 rounded-full bg-[#18231e]" />
          <Wifi className="size-2.5" aria-hidden="true" />
        </div>
        <div className="px-3 pb-3 pt-2">
          <p className="text-[0.5625rem] text-[#6b756f]">JSS2 A · Register</p>
          <p className="text-[0.75rem] font-semibold">{present} of {PUPILS.length} present</p>
          <ul className="mt-2 space-y-1">
            {PUPILS.map((p) => {
              const off = absent[p]
              return (
                <li key={p}>
                  <button
                    type="button"
                    onClick={() => setAbsent((a) => ({ ...a, [p]: !a[p] }))}
                    aria-pressed={!off}
                    aria-label={`${p}: ${off ? 'absent' : 'present'}. Tap to change.`}
                    className="flex w-full items-center justify-between rounded-lg bg-white px-2 py-1.5 text-left text-[0.625rem] transition-colors hover:bg-[#eef6f0]"
                  >
                    {p}
                    <span
                      className={cn(
                        'rounded-md px-1.5 py-0.5 text-[0.5rem] font-bold transition-colors',
                        off ? 'bg-[#fbe9e7] text-[#b42318]' : 'bg-[#e5f3eb] text-[#157347]',
                      )}
                    >
                      {off ? 'A' : 'P'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}

/* ---- 2. Brand colours re-skinning a report card header ---- */

const SWATCHES = [
  { name: 'Green', hex: '#14523A' },
  { name: 'Navy', hex: '#1E3A6E' },
  { name: 'Maroon', hex: '#7A2234' },
  { name: 'Purple', hex: '#4B2A7B' },
  { name: 'Gold', hex: '#9A6A08' },
]

function BrandArt() {
  const [pick, setPick] = useState(SWATCHES[1].hex)
  return (
    <div style={brandVars(pick)} className="mx-auto w-full max-w-[15rem]">
      <div className="overflow-hidden rounded-2xl border border-[#e5e0d6] bg-white text-[#18231e] shadow-[0_24px_40px_-24px_rgb(0_0_0/0.35)]">
        <div className="flex items-center gap-2.5 bg-brand-btn px-3.5 py-3 text-white transition-colors duration-500">
          <span className="grid size-8 place-items-center rounded-full bg-white text-brand-btn transition-colors duration-500">
            <EduosMark className="size-5" />
          </span>
          <span>
            <span className="block text-[0.6875rem] font-bold">Greenfield College</span>
            <span className="block text-[0.5rem] opacity-75">Knowledge · Discipline · Service</span>
          </span>
        </div>
        <div className="space-y-1.5 px-3.5 py-3">
          <p className="text-[0.5625rem] font-semibold uppercase tracking-wider text-brand-btn transition-colors duration-500">
            First term report
          </p>
          {[78, 64, 88].map((w) => (
            <div key={w} className="flex items-center gap-2">
              <span className="h-1.5 w-14 rounded-full bg-[#eeeae2]" />
              <span className="h-1.5 flex-1 rounded-full bg-[#f1eee7]">
                <span
                  className="block h-full rounded-full bg-brand-btn transition-colors duration-500"
                  style={{ width: `${w}%` }}
                />
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 flex justify-center gap-2" role="radiogroup" aria-label="Try a school colour">
        {SWATCHES.map((s) => (
          <button
            key={s.hex}
            type="button"
            role="radio"
            aria-checked={pick === s.hex}
            aria-label={s.name}
            onClick={() => setPick(s.hex)}
            className={cn(
              'size-6 rounded-full ring-offset-2 ring-offset-canvas transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40',
              pick === s.hex && 'ring-2 ring-ink/70',
            )}
            style={{ backgroundColor: s.hex }}
          />
        ))}
      </div>
    </div>
  )
}

/* ---- 3. Who can see what ---- */

const ACCESS: { role: string; can: string[]; cannot: string[] }[] = [
  { role: 'Teacher', can: ['My classes', 'Scores'], cannot: ['Fees'] },
  { role: 'Bursar', can: ['Fees', 'Receipts'], cannot: ['Scores'] },
  { role: 'Principal', can: ['Everything', 'Approvals'], cannot: [] },
]

function AccessArt() {
  return (
    <ul className="mx-auto w-full max-w-[16rem] space-y-2">
      {ACCESS.map((a) => (
        <li
          key={a.role}
          className="rounded-2xl border border-line bg-surface px-3 py-2.5 shadow-[0_10px_24px_-18px_rgb(0_0_0/0.35)]"
        >
          <p className="text-[0.75rem] font-semibold text-ink">{a.role}</p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {a.can.map((c) => (
              <span
                key={c}
                className="inline-flex items-center gap-1 rounded-md bg-success-soft px-1.5 py-0.5 text-[0.625rem] font-medium text-success"
              >
                <Check className="size-2.5" aria-hidden="true" />
                {c}
              </span>
            ))}
            {a.cannot.map((c) => (
              <span
                key={c}
                className="inline-flex items-center gap-1 rounded-md bg-head px-1.5 py-0.5 text-[0.625rem] font-medium text-muted line-through decoration-muted/50"
              >
                <Lock className="size-2.5" aria-hidden="true" />
                {c}
              </span>
            ))}
          </div>
        </li>
      ))}
    </ul>
  )
}

/* ---- Section ---- */

function Column({
  art,
  title,
  body,
  hint,
  half = false,
}: {
  art: ReactNode
  title: string
  body: string
  hint?: string
  /** Phones: one of the two side-by-side tiles (the third spans both). */
  half?: boolean
}) {
  return (
    <div className={cn('flex flex-col bg-surface', !half && 'col-span-2 md:col-span-1')}>
      <div
        className={cn(
          'lp-dots relative flex items-center justify-center border-b border-line bg-canvas md:h-[19rem] md:px-6',
          half ? 'h-[13.5rem] px-3 sm:h-[17rem] sm:px-5' : 'h-[15rem] px-6 sm:h-[17rem]',
        )}
      >
        {/* Half-width tiles on phones are ~170px: draw the art smaller there. */}
        <div className={cn('flex w-full justify-center', half && 'max-sm:[zoom:0.72]')}>{art}</div>
        {hint ? (
          <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap text-[0.6875rem] text-muted">
            {hint}
          </span>
        ) : null}
      </div>
      <div className={cn(half ? 'p-4 sm:p-6 md:p-7' : 'p-6 sm:p-7')}>
        <h3
          className={cn(
            'font-semibold tracking-tight text-ink',
            half ? 'text-[0.9375rem] leading-snug sm:text-lg' : 'text-lg',
          )}
        >
          {title}
        </h3>
        <p
          className={cn(
            'mt-1.5 leading-relaxed text-ink-soft',
            half ? 'text-[0.8125rem] sm:text-sm' : 'text-sm',
          )}
        >
          {body}
        </p>
      </div>
    </div>
  )
}

export function Trust() {
  return (
    <section className="pb-24 sm:pb-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <Reveal className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <h2 className="max-w-xl font-display text-[2.1rem] leading-[1.06] text-ink sm:text-5xl">
            Built for how your school <span className="italic text-brand-btn">really works.</span>
          </h2>
          <p className="max-w-sm text-ink-soft">
            On the phone in a teacher’s hand, in your school’s colours, and only
            showing each person what is theirs.
          </p>
        </Reveal>

        <Reveal delay={80} className="mt-12">
          <div className="grid gap-px overflow-hidden rounded-[2rem] border border-line bg-line shadow-card grid-cols-2 md:grid-cols-3">
            <Column
              half
              art={<PhoneArt />}
              hint="Tap a name"
              title="Made for phones first"
              body="Every screen works on a small Android phone, so registers and scores are done in class, not at the office laptop."
            />
            <Column
              half
              art={<BrandArt />}
              title="In your school’s colours"
              body="Your logo, colour and motto on the dashboard, report cards and every message parents receive."
            />
            <Column
              art={<AccessArt />}
              title="Each role sees only its part"
              body="Teachers see their classes, the bursar sees fees, and every change lands on the audit log."
            />
          </div>
        </Reveal>
      </div>
    </section>
  )
}
