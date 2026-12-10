import { cn } from '@/lib/utils'
import { EduosMark } from './eduos-mark'

interface LogoProps {
  tone?: 'dark' | 'light'
  /** Show the mark only, without the "EduOS" word. */
  compact?: boolean
  className?: string
}

export function Logo({ tone = 'dark', compact = false, className }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <span
        className={cn(
          'grid size-9 place-items-center rounded-[0.6875rem]',
          // The EduOS green mark on a white tile, as on the loading screen.
          tone === 'light' ? 'bg-white text-[#0c5b3c]' : 'bg-white text-[#0c5b3c] ring-1 ring-line',
        )}
        aria-hidden="true"
      >
        <EduosMark className="size-[1.875rem]" />
      </span>
      <span
        className={cn(
          'text-[1.0625rem] font-semibold tracking-tight',
          compact && 'sr-only',
          tone === 'light' ? 'text-white' : 'text-ink',
        )}
      >
        Edu
        <span className={tone === 'light' ? 'text-white/55' : 'text-muted'}>OS</span>
      </span>
    </span>
  )
}
