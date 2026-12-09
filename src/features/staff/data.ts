// Demo data for the Staff screen, from the EduOS design canvas.

export type StaffGroup = 'lead' | 'teacher' | 'admin'
export type StaffStatus = 'active' | 'leave' | 'invited'

export interface StaffMember {
  name: string
  role: string
  classes: string
  contact: string
  /** 'invited' = registered, login details sent, not signed in yet. */
  status: StaffStatus
  group: StaffGroup
  /** Set for staff registered in EduOS (see register-page). */
  id?: string
  email?: string
  staffId?: string
  /** Demo only: the one-time password emailed to them. */
  tempPassword?: string
  details?: Record<string, string | string[]>
}

/** Whole-school counts; the table below shows a sample. */
export const STAFF_TOTAL = 34
export const ROLE_COUNTS: Record<StaffGroup, number> = { lead: 6, teacher: 24, admin: 2 }

export const STAFF: StaffMember[] = [
  { name: 'Ngozi Eze', role: 'Proprietor', classes: 'Whole school', contact: 'ngozi@graceacademy.ng', status: 'active', group: 'admin' },
  { name: 'Dr. Ibe', role: 'Principal', classes: 'Whole school', contact: '0806 555 0199', status: 'active', group: 'lead' },
  { name: 'Mr. Okafor', role: 'HOD · English', classes: 'SS2 Science, SS2 Arts · English', contact: '0803 555 0142', status: 'active', group: 'lead' },
  { name: 'Mrs. Obi', role: 'HOD · Sciences', classes: 'JSS3 B, SS1 Science · Basic Science, Biology', contact: '0802 555 0151', status: 'active', group: 'lead' },
  { name: 'Mrs. Nwankwo', role: 'Bursar', classes: 'Fees and receipts', contact: 'bursar@graceacademy.ng', status: 'active', group: 'admin' },
  { name: 'Mr. Adeyemi', role: 'Teacher', classes: 'SS1 to SS3 · Mathematics', contact: '0807 555 0163', status: 'active', group: 'teacher' },
  { name: 'Miss Eze', role: 'Teacher', classes: 'JSS1 A form teacher · English', contact: '0810 555 0118', status: 'leave', group: 'teacher' },
  { name: 'Mr. Nnadi', role: 'Teacher', classes: 'Not assigned yet', contact: '0812 555 0175', status: 'invited', group: 'teacher' },
  { name: 'Mrs. Ogbu', role: 'Teacher', classes: 'Not assigned yet', contact: 'ogbu@graceacademy.ng', status: 'invited', group: 'teacher' },
]
