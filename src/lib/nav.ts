import {
  BadgeCheck,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  MessagesSquare,
  School,
  ScrollText,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export interface NavItem {
  label: string
  icon: LucideIcon
  to: string
  end?: boolean
  /** Count shown as an orange badge (things waiting on the admin). */
  badge?: number
}

export const NAV_SECTIONS: { title?: string; items: NavItem[] }[] = [
  { items: [{ label: 'Overview', icon: LayoutDashboard, to: '/app', end: true }] },
  {
    title: 'School',
    items: [
      { label: 'School', icon: School, to: '/app/school' },
      { label: 'Students', icon: GraduationCap, to: '/app/students' },
      { label: 'Staff', icon: Users, to: '/app/staff' },
      { label: 'Classes', icon: BookOpen, to: '/app/classes' },
      { label: 'Attendance', icon: CalendarCheck, to: '/app/attendance' },
      { label: 'Results', icon: ClipboardCheck, to: '/app/results', badge: 2 },
    ],
  },
  {
    title: 'Operations',
    items: [
      { label: 'Fees', icon: Wallet, to: '/app/fees' },
      { label: 'Workflows', icon: Workflow, to: '/app/workflows' },
      { label: 'Approvals', icon: BadgeCheck, to: '/app/approvals', badge: 3 },
      { label: 'Messages', icon: MessagesSquare, to: '/app/messages' },
      { label: 'Audit log', icon: ScrollText, to: '/app/audit' },
    ],
  },
]

const ALL = NAV_SECTIONS.flatMap((section) => section.items)

export function findNavItem(pathname: string): NavItem {
  return (
    ALL.filter((item) => !item.end && pathname.startsWith(item.to)).sort(
      (a, b) => b.to.length - a.to.length,
    )[0] ?? ALL[0]
  )
}
