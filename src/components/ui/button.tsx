import { Slot } from '@radix-ui/react-slot'
import { Loader2 } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'subtle' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'bg-brand-btn text-white shadow-sm hover:bg-brand-deep',
  secondary:
    'border border-line-strong bg-surface text-ink hover:bg-canvas',
  outline:
    'border border-line-strong bg-surface text-brand-btn hover:bg-brand-soft',
  ghost: 'text-ink-soft hover:bg-ink/5',
  subtle: 'bg-brand-soft text-brand-btn hover:bg-brand-soft/70',
  danger: 'bg-danger text-white hover:bg-danger/90',
}

const sizes: Record<Size, string> = {
  sm: 'h-10 px-3 text-sm',
  md: 'h-11 px-4 text-sm',
  lg: 'h-12 px-5 phone:px-4 text-[0.9375rem]',
}

interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant
  size?: Size
  loading?: boolean
  asChild?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  asChild = false,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const classes = cn(
    'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[0.625rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20 disabled:pointer-events-none disabled:opacity-55',
    variants[variant],
    sizes[size],
    className,
  )

  if (asChild) {
    return (
      <Slot className={classes} {...props}>
        {children}
      </Slot>
    )
  }

  return (
    <button
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
      ) : null}
      {children}
    </button>
  )
}
