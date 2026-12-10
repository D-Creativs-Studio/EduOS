// Demo data for the Audit log, from the EduOS design canvas.
// "{me}" is the signed-in proprietor.

export type AuditArea = 'Money' | 'Results' | 'People' | 'Settings' | 'Attendance'

export interface AuditEntry {
  id: string
  time: string
  day: string
  who: string
  role: string
  what: string
  area: AuditArea
  before?: string
  after?: string
}

let n = 0
const e = (time: string, day: string, who: string, role: string, what: string, area: AuditArea, before?: string, after?: string): AuditEntry => ({
  id: `GA-LOG-${String(1284 - n++).padStart(5, '0')}`, time, day, who, role, what, area, before, after,
})

export const AUDIT: AuditEntry[] = [
  e('8:02am', 'Today', 'Miss Eze', 'Teacher', 'Submitted the JSS1 A register: 11 present, 1 absent', 'Attendance'),
  e('7:58am', 'Today', 'Mrs. Nwankwo', 'Bursar', 'Recorded a payment from the Nwosu family, receipt GA-2026-0418', 'Money', '', '₦85,000'),
  e('7:00am', 'Today', 'EduOS', 'System', 'Fee reminder ladder sent 41 WhatsApp reminders', 'Money'),
  e('6:45pm', 'Yesterday', '{me}', 'Proprietor', 'Approved and published SS3 Science results', 'Results'),
  e('5:20pm', 'Yesterday', 'Mr. Okafor', 'HOD · English', 'Changed a score: Tobenna Okafor, English CA2', 'Results', '24', '20'),
  e('4:10pm', 'Yesterday', '{me}', 'Proprietor', 'Sent the announcement “End of First term” to 137 families', 'People'),
  e('2:02pm', 'Yesterday', 'Dr. Ibe', 'Principal', 'Turned off the Absence alert workflow', 'Settings', 'On', 'Off'),
  e('11:30am', 'Mon', '{me}', 'Proprietor', 'Approved leave for Miss Eze, 10 to 12 Dec', 'People'),
  e('10:15am', 'Mon', 'Mrs. Nwankwo', 'Bursar', 'Applied a sibling discount to the Eze family', 'Money', '₦345,000', '₦333,000'),
  e('9:00am', 'Mon', '{me}', 'Proprietor', 'Invited Mrs. Ogbu and Mr. Nnadi as teachers', 'People'),
  e('3:40pm', 'Fri', '{me}', 'Proprietor', 'Changed the term end date', 'Settings', '5 Dec 2026', '8 Dec 2026'),
  e('1:12pm', 'Fri', 'Mr. Okafor', 'HOD · English', 'Approved JSS3 B results as HOD', 'Results'),
]
