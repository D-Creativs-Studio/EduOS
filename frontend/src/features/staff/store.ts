// The school's staff list, shared by the Staff page, the registration form
// and sign-in (first-login password change). Kept in this browser.
import { useSyncExternalStore } from 'react'
import { loadState } from '@/features/onboarding/state'
import { formatStaffId, schoolCode, staffNumber } from '@/lib/school-id'
import { STAFF, type StaffMember } from './data'

const KEY = 'eduos.staff.v1'
/** Highest staff number ever given out, so a removed person's number is never reused. */
const SEQ_KEY = 'eduos.staff.seq'
const listeners = new Set<() => void>()
let cache: StaffMember[] = load()

/** This school's code, from its School ID: EDU-7K3Q9P → 7K3Q9P. */
export function currentSchoolCode() {
  return schoolCode(loadState().schoolId)
}

/**
 * Sample staff predate the registration form: give them an id and
 * email/phone. Any staff ID not in this school's format (older saves used
 * GA/STF/035) is rewritten with the school's code, keeping its number.
 */
function normalise(list: StaffMember[]): StaffMember[] {
  const code = currentSchoolCode()
  return list.map((s, i) => {
    const n = staffNumber(s.staffId) ?? i + 1
    const staffId = s.staffId?.startsWith(`${code}-STF-`) ? s.staffId : formatStaffId(code, n)
    if (s.id) return s.staffId === staffId ? s : { ...s, staffId }
    const email = s.contact.includes('@') ? s.contact : undefined
    return {
      ...s,
      id: s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      email,
      staffId,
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

function nextNumber() {
  const used = cache.map((s) => staffNumber(s.staffId) ?? 0)
  const given = Number(localStorage.getItem(SEQ_KEY)) || 0
  // The sample school already has 34 staff on paper.
  return Math.max(34, given, ...used) + 1
}

/** The ID the next person registered will get, e.g. 7K3Q9P-STF-035. */
export function peekStaffId() {
  return formatStaffId(currentSchoolCode(), nextNumber())
}

/** Give out the next staff ID. Call once, when the person is saved. */
export function claimStaffId() {
  const n = nextNumber()
  try {
    localStorage.setItem(SEQ_KEY, String(n))
  } catch {
    // Without storage the list itself still prevents duplicates this visit.
  }
  return formatStaffId(currentSchoolCode(), n)
}

/** Readable one-time password: no 0/O or 1/l mix-ups. */
export function makeTempPassword() {
  const words = ['Mango', 'River', 'Eagle', 'Cocoa', 'Palm', 'Kola', 'Lagoon', 'Baobab', 'Sunbird', 'Okra']
  const w = words[Math.floor(Math.random() * words.length)]
  const digits = String(Math.floor(2000 + Math.random() * 7000))
  const sym = '#@$%&'[Math.floor(Math.random() * 5)]
  return `${w}${sym}${digits}`
}
