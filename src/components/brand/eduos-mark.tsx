import { cn } from '@/lib/utils'
import { LOADER_CAP, LOADER_SHAPES } from './eduos-loader-mark'

/** The EduOS mark (orbits and cap), still. Colour comes from `currentColor`. */
export function EduosMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true" className={cn('block', className)}>
      {LOADER_SHAPES.map((d, i) => (
        <path key={i} d={d} fill="currentColor" />
      ))}
      <path d={LOADER_CAP} fill="currentColor" fillRule="evenodd" />
    </svg>
  )
}
