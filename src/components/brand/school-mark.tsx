import { cn } from '@/lib/utils'

const sizes = {
  sm: 'size-8 rounded-lg text-[0.6875rem]',
  md: 'size-10 rounded-[0.625rem] text-xs',
  lg: 'size-12 rounded-xl text-sm',
} as const

interface SchoolMarkProps {
  name: string
  logo?: string | null
  color?: string
  size?: keyof typeof sizes
  className?: string
}

export function SchoolMark({
  name,
  logo,
  color = '#0c5b3c',
  size = 'md',
  className,
}: SchoolMarkProps) {
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase() || 'E'

  return (
    <span
      className={cn(
        'grid shrink-0 place-items-center overflow-hidden font-semibold text-white',
        sizes[size],
        className,
      )}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {logo ? (
        <img src={logo} alt="" className="size-full bg-white object-cover" />
      ) : (
        initials
      )}
    </span>
  )
}
