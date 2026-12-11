import {
  BadgeCheck,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  MessagesSquare,
  Presentation,
  School,
  ScrollText,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Role } from './session'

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
      { label: 'Teaching', icon: Presentation, to: '/app/teach' },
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

const item = (to: string) => ALL.find((i) => i.to === to)!

/** A teacher's menu: their teaching first, then their classes. No admin badges. */
const TEACHER_SECTIONS: { title?: string; items: NavItem[] }[] = [
  { items: [item('/app/teach')] },
  {
    title: 'My classes',
    items: ['/app/classes', '/app/students', '/app/attendance', '/app/results'].map((to) => ({
      ...item(to),
      badge: undefined,
    })),
  },
  { title: 'Talk', items: [item('/app/messages')] },
]

export function navFor(role: Role) {
  return role === 'teacher' ? TEACHER_SECTIONS : NAV_SECTIONS
}

export function findNavItem(pathname: string): NavItem {
  return (
    ALL.filter((item) => !item.end && pathname.startsWith(item.to)).sort(
      (a, b) => b.to.length - a.to.length,
    )[0] ?? ALL[0]
  )
}

/**
 * The page name the top bar shows for this path: top-level pages only (a
 * class register or staff profile keeps its own heading). Pages hide their
 * own matching heading from tablet up so the name isn't shown twice.
 */
export function shellTitle(pathname: string): string | undefined {
  const path = pathname.replace(/\/$/, '') || '/app'
  const item = findNavItem(path)
  return item.to === path ? item.label : undefined
}
