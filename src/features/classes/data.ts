// Demo data for the Classes screen, from the EduOS design canvas.

export const LEVELS = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'] as const

export type ResultStatus = 'Draft' | 'Submitted' | 'Waiting on you' | 'Published'

export interface ClassArm {
  name: string
  level: string
  teacher: string
  students: number
  /** Attendance today, e.g. "95%" or "Not marked". */
  today: string
  feesPaid: string
  results: ResultStatus
}

const arm = (
  name: string,
  teacher: string,
  students: number,
  today: string,
  feesPaid: string,
  results: ResultStatus,
): ClassArm => ({ name, level: name.split(' ')[0], teacher, students, today, feesPaid, results })

export const CLASSES: ClassArm[] = [
  arm('JSS1 A', 'Miss Eze', 26, '100%', '88%', 'Draft'),
  arm('JSS1 B', 'Mr. Nnadi', 27, 'Not marked', '84%', 'Draft'),
  arm('JSS2 A', 'Mrs. Ogbu', 25, '92%', '80%', 'Submitted'),
  arm('JSS3 B', 'Mrs. Obi', 24, '96%', '71%', 'Waiting on you'),
  arm('SS1 Science', 'Mr. Adeyemi', 23, '91%', '79%', 'Submitted'),
  arm('SS1 Arts', 'Mrs. Agu', 21, 'Not marked', '77%', 'Draft'),
  arm('SS2 Science', 'Mr. Okafor', 24, '95%', '72%', 'Waiting on you'),
  arm('SS3 Science', 'Dr. Ibe', 20, '97%', '85%', 'Published'),
]

export const SUBJECTS: { subject: string; teacher: string | null }[] = [
  { subject: 'English', teacher: 'Mr. Okafor' },
  { subject: 'Mathematics', teacher: 'Mr. Adeyemi' },
  { subject: 'Physics', teacher: 'Mr. Nnadi' },
  { subject: 'Chemistry', teacher: 'Mrs. Obi' },
  { subject: 'Biology', teacher: 'Mrs. Obi' },
  { subject: 'Civic Education', teacher: 'Mrs. Agu' },
  { subject: 'Further Maths', teacher: null },
]
