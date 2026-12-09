// Demo data for the Attendance screens, from the EduOS design canvas.

export type RegisterState = 'done' | 'late' | 'none'

export interface ClassRegister {
  cls: string
  teacher: string
  state: RegisterState
  markedAt: string
  enrolled: number
  present: number
  absent: number
  late: number
  /** Attendance this week, 0–100. */
  week: number
}

const r = (
  cls: string,
  teacher: string,
  state: RegisterState,
  markedAt: string,
  enrolled: number,
  present: number,
  absent: number,
  late: number,
  week: number,
): ClassRegister => ({ cls, teacher, state, markedAt, enrolled, present, absent, late, week })

export const REGISTERS: ClassRegister[] = [
  r('JSS1 A', 'Miss Eze', 'done', '7:52am', 26, 26, 0, 1, 98),
  r('JSS1 B', 'Mr. Nnadi', 'none', '', 27, 0, 0, 0, 91),
  r('JSS1 C', 'Mrs. Ogbu', 'done', '8:05am', 25, 23, 2, 0, 94),
  r('JSS2 A', 'Mrs. Ogbu', 'done', '8:10am', 25, 23, 2, 2, 92),
  r('JSS3 B', 'Mrs. Obi', 'late', '9:24am', 24, 23, 1, 3, 95),
  r('SS1 Science', 'Mr. Adeyemi', 'done', '7:58am', 23, 21, 2, 1, 90),
  r('SS1 Arts', 'Mrs. Agu', 'none', '', 21, 0, 0, 0, 84),
  r('SS2 Science', 'Mr. Okafor', 'done', '8:02am', 24, 22, 2, 2, 87),
  r('SS2 Commercial', 'Mr. Nnadi', 'done', '8:15am', 22, 19, 3, 1, 86),
  r('SS3 Science', 'Dr. Ibe', 'done', '7:49am', 20, 19, 1, 0, 96),
]

export const LEVEL_WEEK: [string, number][] = [
  ['JSS1', 94],
  ['JSS2', 93],
  ['JSS3', 95],
  ['SS1', 87],
  ['SS2', 86],
  ['SS3', 96],
]
