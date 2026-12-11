// Who is signed in on this device, and so which view of EduOS they get.
//
// Demo only: this decides what the screen shows, not what someone is allowed
// to read. Real access control needs the server to check each person's role
// on every request, which comes with the backend.
import { useSyncExternalStore } from 'react'

export type Role = 'admin' | 'teacher'

export interface Session {
  role: Role
  /** Shown in the account menu, e.g. "Mr. Adeyemi". Empty: the school account's name. */
  name: string
  email: string
  /** Under the name in the account menu, e.g. "Teacher · Mathematics". */
  title: string
  /** The sample teacher from "Try as a teacher": can switch back to the admin view. */
  demo?: boolean
}

const KEY = 'eduos.session.v1'
const listeners = new Set<() => void>()

/** Before this existed everyone signed in as the school admin: keep that the default. */
const ADMIN: Session = { role: 'admin', name: '', email: '', title: 'Proprietor' }

/** The demo teacher. The board, timetable and lesson notes are his. */
export const DEMO_TEACHER: Session = {
  role: 'teacher',
  name: 'Mr. Adeyemi',
  email: 'adeyemi@demo.eduos.app',
  title: 'Teacher · Mathematics',
  demo: true,
}

function read(): Session {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return ADMIN
    const s = JSON.parse(raw) as Partial<Session>
    if (s.role !== 'teacher') return ADMIN
    return {
      role: 'teacher',
      name: typeof s.name === 'string' ? s.name.slice(0, 80) : '',
      email: typeof s.email === 'string' ? s.email.slice(0, 120) : '',
      title: typeof s.title === 'string' ? s.title.slice(0, 80) : 'Teacher',
      demo: s.demo === true,
    }
  } catch {
    return ADMIN
  }
}

let current = read()

function commit(next: Session) {
  current = next
  try {
    if (next.role === 'admin') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage blocked: the view still changes for this visit.
  }
  listeners.forEach((l) => l())
}

export function useSession(): Session {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}

export const getSession = () => current

export function signInAsTeacher(session: Omit<Session, 'role'>) {
  commit({ ...session, role: 'teacher' })
}

export function signInAsAdmin() {
  commit(ADMIN)
}

/** Where someone lands after signing in. */
export function homeFor(role: Role) {
  return role === 'teacher' ? '/app/teach' : '/app'
}

/** Pages a teacher can open: their teaching, classes, students and messages. */
const TEACHER_PAGES = ['/app/teach', '/app/classes', '/app/students', '/app/attendance', '/app/results', '/app/messages']

export function canOpen(role: Role, pathname: string) {
  if (role === 'admin') return true
  const path = pathname.replace(/\/$/, '')
  // The report card design is the school's, not a teacher's.
  if (path.startsWith('/app/results/template')) return false
  return TEACHER_PAGES.some((p) => path === p || path.startsWith(`${p}/`))
}
