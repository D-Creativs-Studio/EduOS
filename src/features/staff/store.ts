// The school's staff list, shared by the Staff page, the registration form
// and sign-in (first-login password change). Kept in this browser.
import { useSyncExternalStore } from 'react'
import { STAFF, type StaffMember } from './data'

const KEY = 'eduos.staff.v1'
const listeners = new Set<() => void>()
let cache: StaffMember[] = load()

/** Sample staff predate the registration form: give them an id, staff number and email/phone. */
function normalise(list: StaffMember[]): StaffMember[] {
  return list.map((s, i) => {
    if (s.id) return s
    const email = s.contact.includes('@') ? s.contact : undefined
    return {
      ...s,
      id: s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      email,
      staffId: s.staffId ?? `GA/STF/${String(i + 1).padStart(3, '0')}`,
      details: s.details ?? (email ? {} : { phone: s.contact }),
    }
  })
}

function load(): StaffMember[] {
  try {
    const raw = localStorage.getItem(KEY)
    return normalise(raw ? (JSON.parse(raw) as StaffMember[]) : STAFF)
  } catch {
    return normalise(STAFF)
  }
}

function commit(next: StaffMember[]) {
  cache = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage full (usually a large photo): keep it for this session.
  }
  listeners.forEach((l) => l())
}

export function useStaff() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => cache,
  )
}

export const getStaff = () => cache
export const getMember = (id: string) => cache.find((s) => s.id === id)

export function addStaff(m: StaffMember) {
  commit([...cache, m])
}

export function updateStaff(key: string, patch: Partial<StaffMember>) {
  commit(cache.map((s) => ((s.id ?? s.name) === key ? { ...s, ...patch } : s)))
}

export function removeStaff(key: string) {
  commit(cache.filter((s) => (s.id ?? s.name) !== key))
}

export function findByEmail(email: string, exceptId?: string) {
  const e = email.trim().toLowerCase()
  return cache.find((s) => s.id !== exceptId && (s.email ?? s.contact).toLowerCase() === e)
}

/** Next free staff number, e.g. GA/STF/035. */
export function nextStaffId(prefix: string) {
  const used = cache.map((s) => Number(s.staffId?.split('/').pop())).filter(Number.isFinite)
  const n = Math.max(34, ...used) + 1
  return `${prefix}/STF/${String(n).padStart(3, '0')}`
}

/** Readable one-time password: no 0/O or 1/l mix-ups. */
export function makeTempPassword() {
  const words = ['Mango', 'River', 'Eagle', 'Cocoa', 'Palm', 'Kola', 'Lagoon', 'Baobab', 'Sunbird', 'Okra']
  const w = words[Math.floor(Math.random() * words.length)]
  const digits = String(Math.floor(2000 + Math.random() * 7000))
  const sym = '#@$%&'[Math.floor(Math.random() * 5)]
  return `${w}${sym}${digits}`
}
