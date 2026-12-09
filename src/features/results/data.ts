// Demo data for the Results screen, from the EduOS design canvas.

export type Stage = 'draft' | 'submitted' | 'waiting' | 'published'

export interface ClassResult {
  cls: string
  subjectsIn: number
  subjects: number
  stage: Stage
}

export const CLASS_RESULTS: ClassResult[] = [
  { cls: 'SS2 Science', subjectsIn: 9, subjects: 9, stage: 'waiting' },
  { cls: 'JSS3 B', subjectsIn: 12, subjects: 12, stage: 'waiting' },
  { cls: 'SS3 Science', subjectsIn: 9, subjects: 9, stage: 'published' },
  { cls: 'JSS2 A', subjectsIn: 12, subjects: 12, stage: 'submitted' },
  { cls: 'SS1 Science', subjectsIn: 8, subjects: 9, stage: 'submitted' },
  { cls: 'JSS1 A', subjectsIn: 7, subjects: 12, stage: 'draft' },
  { cls: 'JSS1 B', subjectsIn: 4, subjects: 12, stage: 'draft' },
  { cls: 'SS1 Arts', subjectsIn: 5, subjects: 9, stage: 'draft' },
]

export const BROADSHEET_SUBJECTS = ['Eng', 'Maths', 'Phy', 'Chem', 'Bio']

export const BROADSHEET: { name: string; scores: number[]; position: string }[] = [
  { name: 'Adaeze Nwosu', scores: [88, 91, 84, 86, 90], position: '1st' },
  { name: 'Tobenna Okafor', scores: [85, 87, 82, 84, 81], position: '2nd' },
  { name: 'Ifeoma Chukwu', scores: [82, 79, 80, 78, 84], position: '3rd' },
  { name: 'Chidera Eze', scores: [80, 74, 77, 76, 82], position: '4th' },
  { name: 'Kelechi Amadi', scores: [76, 78, 73, 79, 75], position: '5th' },
  { name: 'Emeka Uche', scores: [61, 55, 58, 60, 62], position: '18th' },
]
