export type WorkflowIconKey =
  | 'wallet'
  | 'calendar'
  | 'badge'
  | 'clipboard'
  | 'clock'

export interface StarterWorkflow {
  id: string
  name: string
  summary: string
  trigger: string
  actions: string[]
  icon: WorkflowIconKey
  recommended?: boolean
}

export const STARTER_WORKFLOWS: StarterWorkflow[] = [
  {
    id: 'fee-reminder',
    name: 'Fee reminder ladder',
    summary:
      'Message every parent with an unpaid balance, give them a week, then lock results until the fees are cleared.',
    trigger: 'Fees unpaid 21 days after the due date',
    actions: ['WhatsApp reminder', 'Wait 7 days', 'Lock results'],
    icon: 'wallet',
    recommended: true,
  },
  {
    id: 'absence-alert',
    name: 'Absence alert',
    summary:
      'Tell the form teacher and the parent the evening a student misses their third day in a row, and log it on the record.',
    trigger: 'A student is absent 3 days in a row',
    actions: ['Alert form teacher', 'Alert parent', 'Log on record'],
    icon: 'calendar',
  },
  {
    id: 'result-approval',
    name: 'Result approval',
    summary:
      'Route submitted scores to the HOD, then the principal. Report cards publish to parents only after the final approval.',
    trigger: 'A teacher submits scores',
    actions: ['HOD approval', 'Principal approval', 'Publish results'],
    icon: 'badge',
    recommended: true,
  },
  {
    id: 'admission-pipeline',
    name: 'Admission pipeline',
    summary:
      'Check documents, book the entrance exam and send the offer letter — then invoice the first term fees automatically.',
    trigger: 'An admission form is submitted',
    actions: ['Check documents', 'Book exam', 'Send offer', 'Invoice fees'],
    icon: 'clipboard',
  },
  {
    id: 'staff-leave',
    name: 'Staff leave',
    summary:
      'Send leave requests to the section head, notify the admin and create a cover task for the teacher taking over.',
    trigger: 'A staff member requests leave',
    actions: ['Section head approval', 'Notify admin', 'Create cover task'],
    icon: 'clock',
  },
]
