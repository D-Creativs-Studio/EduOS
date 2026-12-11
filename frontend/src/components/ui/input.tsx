import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'h-11 w-full rounded-[0.625rem] border border-line-strong bg-surface px-3.5 text-[0.9375rem] text-ink transition-colors placeholder:text-muted/60 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:bg-canvas disabled:text-muted aria-invalid:border-danger aria-invalid:focus:border-danger aria-invalid:focus:ring-danger/10',
        className,
      )}
      {...props}
    />
  )
}
