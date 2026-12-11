import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

type Tone = 'neutral' | 'primary' | 'accent' | 'success' | 'warning' | 'outline'

const tones: Record<Tone, string> = {
  neutral: 'bg-canvas text-ink-soft ring-1 ring-line',
  primary: 'bg-primary-soft text-primary',
  accent: 'bg-accent-soft text-accent',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  outline: 'text-muted ring-1 ring-line-strong',
}

interface BadgeProps extends ComponentProps<'span'> {
  tone?: Tone
}

export function Badge({ tone = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.6875rem] font-medium leading-5',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}
