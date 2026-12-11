// Demo data for the School screen. Bracketed values are placeholders the
// school fills in; they aren't collected during onboarding yet.
import type { PillTone } from '@/components/app/kit'

export const SCHOOL_DETAILS = {
  street: '[STREET ADDRESS]',
  phone: '0803 555 0100',
  email: 'info@graceacademy.ng',
  principal: 'Dr. Ibe',
  registration: '[STATE REG. NUMBER]',
}

export const TERMS: { name: string; dates: string; status: string; tone: PillTone }[] = [
  { name: 'First term', dates: 'Wed 8 Oct to Tue 8 Dec 2026', status: 'Current · last day', tone: 'brand' },
  { name: 'Second term', dates: 'Not set yet', status: 'Set dates', tone: 'amber' },
  { name: 'Third term', dates: 'Not set yet', status: 'Upcoming', tone: 'grey' },
]

export const LEVELS = [
  // Matches the class arms on the Classes page.
  { name: 'JSS1', arms: 'A, B', count: 53 },
  { name: 'JSS2', arms: 'A', count: 25 },
  { name: 'JSS3', arms: 'B', count: 24 },
  { name: 'SS1', arms: 'Science, Arts', count: 44 },
  { name: 'SS2', arms: 'Science', count: 24 },
  { name: 'SS3', arms: 'Science', count: 20 },
]

export type ScorePart = { name: string; max: number }
export type GradeBand = { grade: string; min: number; remark: string }

// Matches the Results broadsheet: CA 40 + exam 60.
export const DEFAULT_SPLIT: ScorePart[] = [
  { name: 'First test (CA 1)', max: 20 },
  { name: 'Second test (CA 2)', max: 20 },
  { name: 'Exam', max: 60 },
]

// WAEC-style scale, highest first.
export const DEFAULT_BANDS: GradeBand[] = [
  { grade: 'A1', min: 75, remark: 'Excellent' },
  { grade: 'B2', min: 70, remark: 'Very good' },
  { grade: 'B3', min: 65, remark: 'Good' },
  { grade: 'C4', min: 60, remark: 'Credit' },
  { grade: 'C5', min: 55, remark: 'Credit' },
  { grade: 'C6', min: 50, remark: 'Credit' },
  { grade: 'D7', min: 45, remark: 'Pass' },
  { grade: 'E8', min: 40, remark: 'Pass' },
  { grade: 'F9', min: 0, remark: 'Fail' },
]

export const BILLING = {
  plan: 'Growth',
  perStudent: 1_500,
  students: 190,
  studentLimit: 500,
  smsLeft: 1_240,
  smsTotal: 3_000,
  card: 'Verve card ending 4821',
  nextDate: '5 Jan 2027',
}

export const INVOICES = [
  { id: 'INV-2026-031', term: 'First term 2026/27', students: 190, amount: 285_000, status: 'Paid' },
  { id: 'INV-2026-018', term: 'Third term 2025/26', students: 184, amount: 276_000, status: 'Paid' },
  { id: 'INV-2026-007', term: 'Second term 2025/26', students: 181, amount: 271_500, status: 'Paid' },
  { id: 'INV-2025-044', term: 'First term 2025/26', students: 176, amount: 264_000, status: 'Paid' },
] as const
