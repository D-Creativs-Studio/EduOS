import { CLASSES } from '@/features/classes/data'
// Demo data for the Students screens, from the EduOS design canvas.

export type FeeStatus = 'paid' | 'part' | 'owing'

export interface Student {
  id: string
  name: string
  cls: string
  parent: string
  phone: string | null
  fee: FeeStatus
  /** Attendance this term, 0–100. */
  attendance: number
  score: number
  newThisTerm?: boolean
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z]+/g, '-')

const s = (
  name: string,
  cls: string,
  parent: string,
  phone: string,
  fee: FeeStatus,
  attendance: number,
  score: number,
  newThisTerm = false,
): Student => ({ id: slug(name), name, cls, parent, phone: phone || null, fee, attendance, score, newThisTerm })

/** Whole-school counts for the filter chips; the table shows a sample. */
/** Whole-school counts. The total is the sum of the class arms on the Classes page. */
export const STUDENT_TOTALS = {
  all: CLASSES.reduce((n, c) => n + c.students, 0),
  owing: 44,
  nophone: 3,
  low: 11,
  new: 14,
}

export const STUDENTS: Student[] = [
  s('Adaeze Nwosu', 'SS2 Science', 'Mrs. Nwosu', '0802 555 0110', 'paid', 98, 86.2),
  s('Chidera Eze', 'SS2 Science', 'Mr. Eze', '0809 555 0133', 'paid', 92, 78.4),
  s('Chukwuemeka Obi', 'JSS3 B', 'Mrs. Obi', '0703 555 0187', 'owing', 88, 64.0),
  s('Emeka Uche', 'SS2 Science', 'Mr. Uche', '', 'owing', 79, 58.9),
  s('Ifeoma Chukwu', 'SS2 Science', 'Mrs. Chukwu', '0705 555 0171', 'part', 95, 80.1),
  s('Kelechi Amadi', 'SS2 Science', 'Mr. Amadi', '0806 555 0124', 'paid', 90, 77.0),
  s('Nneka Okoro', 'JSS1 A', 'Mrs. Okoro', '0813 555 0160', 'paid', 100, 82.5, true),
  s('Obinna Eze', 'JSS1 A', 'Mr. Eze', '0809 555 0133', 'part', 97, 74.3, true),
  s('Somto Agu', 'SS1 Arts', 'Mrs. Agu', '', 'paid', 84, 69.8),
  s('Tobenna Okafor', 'SS2 Science', 'Mr. Okafor', '0803 555 0142', 'paid', 96, 83.9),
]

export function findStudent(id: string | undefined) {
  return STUDENTS.find((st) => st.id === id)
}
