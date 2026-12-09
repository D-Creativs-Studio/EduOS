// Demo data for the Overview screen, from the EduOS design canvas.
import type { Tone } from '@/components/app/kit'

export const KPIS: { label: string; value: string; note: string; tone: Tone }[] = [
  { label: 'Students', value: '412', note: '18 classes · 34 staff', tone: 'muted' },
  { label: 'Collected this term', value: '₦14.2M', note: '78% of ₦18.2M billed', tone: 'brand' },
  { label: 'Outstanding fees', value: '₦4.0M', note: '96 families owing', tone: 'owe' },
  { label: 'Attendance today', value: '93%', note: '29 absent · 2 classes not marked', tone: 'warn' },
]

export const FEES_BY_CLASS = [
  { cls: 'JSS1', paid: 86, owing: '₦410k' },
  { cls: 'JSS2', paid: 81, owing: '₦560k' },
  { cls: 'JSS3', paid: 74, owing: '₦820k' },
  { cls: 'SS1', paid: 79, owing: '₦690k' },
  { cls: 'SS2', paid: 72, owing: '₦880k' },
  { cls: 'SS3', paid: 83, owing: '₦640k' },
]

export const APPROVALS = [
  { title: 'SS2 Science results', meta: 'Approved by HOD Mr. Okafor · waiting on you' },
  { title: 'JSS3 B results', meta: 'Approved by HOD Mrs. Obi · waiting on you' },
  { title: 'Leave request: Miss Eze', meta: '10 to 12 Dec · HOD approved' },
]

/** Shown beside a workflow when it's switched on. */
export const WORKFLOW_STATS: Record<string, string> = {
  'fee-reminder': '41 sent this week',
  'result-approval': '2 waiting',
  'staff-leave': '1 waiting',
  'absence-alert': 'Watching',
  'admission-pipeline': 'No forms yet',
}

export const ACTIVITY: {
  text: string
  when: string
  kind: 'good' | 'waiting' | 'problem' | 'info'
}[] = [
  { text: 'Mrs. Nwankwo recorded ₦85,000 from Adaeze Nwosu’s parent', when: '12 minutes ago', kind: 'good' },
  { text: 'Mr. Okafor submitted SS2 Science scores for approval', when: '1 hour ago', kind: 'waiting' },
  { text: 'Fee reminders sent to 41 JSS3 and SS2 parents on WhatsApp', when: '3 hours ago', kind: 'good' },
  { text: 'JSS1 A and SS1 Arts attendance not marked by 9am', when: 'Today, 9:00am', kind: 'problem' },
  { text: 'Miss Eze requested leave for 10 to 12 Dec', when: 'Yesterday', kind: 'info' },
]
