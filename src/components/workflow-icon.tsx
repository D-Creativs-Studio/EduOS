import type { WorkflowIconKey } from '@/lib/workflows'
import {
  BadgeCheck,
  CalendarDays,
  ClipboardList,
  Clock,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const icons: Record<WorkflowIconKey, LucideIcon> = {
  wallet: Wallet,
  calendar: CalendarDays,
  badge: BadgeCheck,
  clipboard: ClipboardList,
  clock: Clock,
}

export function WorkflowIcon({
  icon,
  className,
}: {
  icon: WorkflowIconKey
  className?: string
}) {
  const Icon = icons[icon]
  return <Icon className={className} aria-hidden="true" />
}
