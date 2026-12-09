// Report card template settings, kept in this browser for the demo.

export type HeaderStyle = 'centred' | 'left' | 'banner'

export type SectionKey =
  | 'photo'
  | 'position'
  | 'subjectPosition'
  | 'classAverage'
  | 'attendance'
  | 'affective'
  | 'psychomotor'
  | 'gradeKey'
  | 'fees'
  | 'nextTerm'

export interface CommentBand {
  /** Lowest average this comment is used for. */
  min: number
  text: string
}

export interface ReportSettings {
  header: HeaderStyle
  colour: 'brand' | 'mono'
  title: string
  show: Record<SectionKey, boolean>
  principalName: string
  signature: string | null
  autoComment: boolean
  comments: CommentBand[]
  footer: string
}

export const SECTIONS: { key: SectionKey; label: string; hint: string; group: 'Scores' | 'Student' | 'Extras' }[] = [
  { key: 'position', label: 'Position in class', hint: 'e.g. 4th of 32', group: 'Scores' },
  { key: 'subjectPosition', label: 'Position in each subject', hint: 'A column in the scores table', group: 'Scores' },
  { key: 'classAverage', label: 'Class average per subject', hint: 'A column in the scores table', group: 'Scores' },
  { key: 'gradeKey', label: 'Grade key', hint: 'A1 75–100 … F9 0–39', group: 'Scores' },
  { key: 'photo', label: 'Student photo', hint: 'From the student’s profile', group: 'Student' },
  { key: 'attendance', label: 'Attendance', hint: 'Days present out of days open', group: 'Student' },
  { key: 'affective', label: 'Behaviour ratings', hint: 'Punctuality, neatness, politeness…', group: 'Student' },
  { key: 'psychomotor', label: 'Skills ratings', hint: 'Handwriting, sports, creative arts…', group: 'Student' },
  { key: 'fees', label: 'Fees balance', hint: 'Shows only when something is owed', group: 'Extras' },
  { key: 'nextTerm', label: 'Next term begins', hint: 'Date from the school calendar', group: 'Extras' },
]

export const DEFAULT_SETTINGS: ReportSettings = {
  header: 'centred',
  colour: 'brand',
  title: 'Termly report card',
  show: {
    photo: true,
    position: true,
    subjectPosition: false,
    classAverage: true,
    attendance: true,
    affective: true,
    psychomotor: true,
    gradeKey: true,
    fees: true,
    nextTerm: true,
  },
  principalName: 'Dr. Ibe',
  signature: null,
  autoComment: true,
  comments: [
    { min: 70, text: 'An excellent result. Keep up the hard work and good conduct.' },
    { min: 55, text: 'A good result. With more focus, even better grades are within reach.' },
    { min: 40, text: 'A fair result. More effort is needed, especially in weaker subjects.' },
    { min: 0, text: 'This result is below expectation. Please see the form teacher to agree a plan.' },
  ],
  footer: 'This report card is not valid without the school stamp and the principal’s signature.',
}

const KEY = 'eduos.reportcard.v1'

export function loadSettings(): ReportSettings {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return DEFAULT_SETTINGS
    const saved = JSON.parse(raw) as Partial<ReportSettings>
    return { ...DEFAULT_SETTINGS, ...saved, show: { ...DEFAULT_SETTINGS.show, ...saved.show } }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function storeSettings(s: ReportSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
    return true
  } catch {
    // Usually a signature image too big for storage.
    return false
  }
}

/* ---------- Sample student for the preview ---------- */

export const SAMPLE = {
  name: 'Chiamaka Okafor',
  admission: 'GA/2024/0157',
  className: 'JSS2 A',
  gender: 'Female',
  age: 12,
  inClass: 32,
  position: 4,
  daysOpen: 62,
  daysPresent: 59,
  feesOwed: 35_000,
  teacher: 'Mrs. Adaeze Nwosu',
  teacherComment:
    'Chiamaka is attentive and helpful in class. She should keep practising her Mathematics at home.',
  // [subject, CA 1, CA 2, exam, position in subject, class average]
  subjects: [
    ['English Language', 17, 16, 48, 3, 62],
    ['Mathematics', 13, 14, 35, 9, 58],
    ['Basic Science', 18, 17, 50, 2, 64],
    ['Basic Technology', 15, 16, 41, 6, 60],
    ['Social Studies', 18, 18, 52, 1, 67],
    ['Civic Education', 17, 15, 46, 4, 63],
    ['Igbo Language', 16, 17, 44, 5, 61],
    ['Christian Religious Studies', 19, 18, 51, 2, 66],
    ['Agricultural Science', 14, 15, 39, 8, 57],
    ['Computer Studies', 18, 19, 53, 1, 65],
  ] as [string, number, number, number, number, number][],
  affective: [
    ['Punctuality', 5],
    ['Neatness', 4],
    ['Politeness', 5],
    ['Attentiveness in class', 4],
    ['Relationship with others', 5],
  ] as [string, number][],
  psychomotor: [
    ['Handwriting', 4],
    ['Sports and games', 3],
    ['Drawing and painting', 4],
    ['Musical skills', 3],
  ] as [string, number][],
}
