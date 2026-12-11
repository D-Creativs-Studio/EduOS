import { useId } from 'react'
import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import { LOADER_CAP, LOADER_PENS, LOADER_SHAPES } from './eduos-loader-mark'

/** The animated EduOS mark from the design's Loading board. */
export function EduosLoaderMark({ size = 144, className }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      aria-hidden="true"
      className={cn('block text-brand-btn', className)}
    >
      <defs>
        {LOADER_PENS.map((pen, i) => (
          <mask key={i} id={`${uid}-m${i}`} maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
            <path
              className="eduos-pen"
              d={pen.d}
              fill="none"
              stroke="#fff"
              strokeWidth={pen.width}
              strokeLinejoin="round"
              strokeDasharray={`${pen.len} ${pen.len}`}
              style={{ '--pen-len': pen.len, animationDelay: `${i * 0.1}s` } as CSSProperties}
            />
          </mask>
        ))}
      </defs>
      {LOADER_SHAPES.map((d, i) => (
        <path key={i} d={d} fill="currentColor" mask={`url(#${uid}-m${i})`} />
      ))}
      <g className="eduos-cap">
        <path d={LOADER_CAP} fill="currentColor" fillRule="evenodd" />
      </g>
    </svg>
  )
}

const BRANDS = {
  eduos: { first: 'Edu', tagline: 'One Platform. Smarter Education.', label: 'Loading EduOS' },
  boardos: { first: 'Board', tagline: 'The classroom board, from EduOS.', label: 'Loading BoardOS' },
}

/**
 * Loading screen: the drawing mark over the EduOS (or BoardOS) wordmark.
 * White with the green mark, or dark when the device is set to dark.
 * `fullscreen` covers the viewport (app start); otherwise it fills the
 * content area of a page while that page loads.
 */
export function EduosLoader({
  fullscreen = false,
  label,
  brand = 'eduos',
}: {
  fullscreen?: boolean
  label?: string
  brand?: keyof typeof BRANDS
}) {
  const b = BRANDS[brand]
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center gap-[1.125rem] p-10',
        fullscreen ? 'fixed inset-0 z-[100] bg-white dark:bg-canvas' : 'min-h-[60vh] w-full',
      )}
    >
      <EduosLoaderMark size={fullscreen ? (brand === 'boardos' ? 168 : 144) : 112} />
      <div className="text-center" aria-hidden="true">
        <p className={cn('font-display leading-none text-ink', brand === 'boardos' ? 'text-[2.75rem]' : 'text-[1.75rem]')}>
          {b.first}<span className="text-brand-btn">OS</span>
        </p>
        <p className={cn('mt-1.5 font-medium tracking-wide text-muted', brand === 'boardos' ? 'mt-2.5 text-[0.9375rem]' : 'text-[0.8125rem]')}>
          {b.tagline}
        </p>
      </div>
      <span className="sr-only">{label ?? b.label}</span>
    </div>
  )
}
