import { cn } from '@/lib/utils'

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
          'grid size-9 place-items-center rounded-[11px]',
          tone === 'light' ? 'bg-white text-[#0c5b3c]' : 'bg-primary text-white',
        )}
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none">
          <rect x="5" y="14" width="3" height="6" rx="1.5" fill="currentColor" opacity="0.55" />
          <rect x="10.5" y="10" width="3" height="10" rx="1.5" fill="currentColor" opacity="0.8" />
          <rect x="16" y="5" width="3" height="15" rx="1.5" fill="currentColor" />
        </svg>
      </span>
      <span
        className={cn(
          'text-[17px] font-semibold tracking-tight',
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
