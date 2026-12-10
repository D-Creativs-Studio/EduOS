// Which students are in which class. Shared by the Classes page, each class
// register and the Students list. Changes are kept in this browser.
import { useSyncExternalStore } from 'react'
import { STUDENTS } from '@/features/students/data'
import { CLASSES } from './data'

export interface Pupil {
  id: string
  name: string
  /** Class name, or '' when not in a class yet. */
  cls: string
  parent: string
  phone: string | null
  /** New admission this session, not yet placed in a class. */
  newAdmission?: boolean
}

const FIRST = [
  'Amaka', 'Chinedu', 'Ngozi', 'Ikenna', 'Chioma', 'Uchenna', 'Adanna', 'Ebuka', 'Ifunanya', 'Nnamdi',
  'Oluchi', 'Chibuike', 'Ugochi', 'Kamsi', 'Ebere', 'Ndubuisi', 'Chiamaka', 'Onyeka', 'Zikora', 'Tochukwu',
  'Munachi', 'Obiora', 'Ijeoma', 'Kosisochukwu', 'Ada', 'Arinze', 'Nkechi', 'Somadina',
]
const LAST = [
  'Okeke', 'Nwankwo', 'Eze', 'Okonkwo', 'Obi', 'Nwachukwu', 'Ibe', 'Onyekachi', 'Anyanwu', 'Uzor',
  'Ezeh', 'Chukwu', 'Nnaji', 'Ogbonna', 'Okafor', 'Agu', 'Udeh', 'Mbah', 'Onwuka', 'Ekwueme',
]

const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-')

/**
 * The sample school: the named students from the Students list, then
 * generated classmates so each class has its full count.
 */
function sampleRoster(): Pupil[] {
  const list: Pupil[] = STUDENTS.map((s) => ({
    id: s.id,
    name: s.name,
    cls: s.cls,
    parent: s.parent,
    phone: s.phone,
  }))
  const used = new Set(list.map((p) => p.name))
  let seed = 7
  for (const arm of CLASSES) {
    let have = list.filter((p) => p.cls === arm.name).length
    while (have < arm.students) {
      seed = (seed * 37 + 11) % 9973
      const name = `${FIRST[seed % FIRST.length]} ${LAST[(seed >> 3) % LAST.length]}`
      if (used.has(name)) continue
      used.add(name)
      const last = name.split(' ')[1]
      list.push({
        id: slug(name),
        name,
        cls: arm.name,
        parent: `${seed % 2 ? 'Mrs.' : 'Mr.'} ${last}`,
        phone: `080${(seed % 9) + 1} 555 ${String(seed % 10000).padStart(4, '0')}`,
      })
      have++
    }
  }
  // New admissions waiting for a class.
  const admitted = [
    ['Chisom Okpara', 'Mrs. Okpara'],
    ['Daberechi Nweke', 'Mr. Nweke'],
    ['Ezinne Ukaegbu', 'Mrs. Ukaegbu'],
    ['Favour Onuoha', 'Mr. Onuoha'],
    ['Godswill Iroh', 'Mrs. Iroh'],
    ['Precious Akah', 'Mr. Akah'],
  ]
  for (const [name, parent] of admitted) {
    list.push({ id: slug(name), name, cls: '', parent, phone: null, newAdmission: true })
  }
  return list
}

const KEY = 'eduos.roster.v1'
const BASE = sampleRoster()
const listeners = new Set<() => void>()

/** Only moves are saved: student id → class name ('' = no class). */
function loadMoves(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

let moves = loadMoves()
let cache = build()

function build(): Pupil[] {
  return BASE.map((p) => (p.id in moves ? { ...p, cls: moves[p.id] } : p))
}

function commit(next: Record<string, string>) {
  moves = next
  cache = build()
  try {
    localStorage.setItem(KEY, JSON.stringify(moves))
  } catch {
    // Kept for this visit.
  }
  listeners.forEach((fn) => fn())
}

export function useRoster() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => cache,
  )
}

/** Put these students in a class (moving them out of any other). */
export function assignToClass(ids: string[], cls: string) {
  commit({ ...moves, ...Object.fromEntries(ids.map((id) => [id, cls])) })
}

export function removeFromClass(id: string) {
  commit({ ...moves, [id]: '' })
}

export function countIn(list: Pupil[], cls: string) {
  return list.filter((p) => p.cls === cls).length
}
