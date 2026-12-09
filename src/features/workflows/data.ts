// The steps behind each starter template. Ids match STARTER_WORKFLOWS so
// on/off state is shared with onboarding and the dashboard.
// "[School]" in a message is replaced with the school's name.
import type { Audience, StepInput, Trigger } from './model'

export interface TemplateFlow {
  /** Shown while it's switched on. */
  stat: string
  trigger: Trigger
  audience: Audience
  steps: StepInput[]
}

export const TEMPLATE_FLOWS: Record<string, TemplateFlow> = {
  'fee-reminder': {
    stat: '41 reminders sent this week · 9 families paid after',
    trigger: { kind: 'fees-unpaid', value: 7 },
    audience: 'all',
    steps: [
      {
        kind: 'message',
        to: 'parent',
        channels: ['whatsapp'],
        text: 'Good morning [Parent name], this is [School]. [Child name]’s First term fees have a balance of [Amount owed]. You can pay by transfer or at the bursary. Thank you.',
      },
      { kind: 'wait', days: 7 },
      {
        kind: 'message',
        to: 'parent',
        channels: ['whatsapp', 'sms'],
        text: 'Hello [Parent name], a reminder from [School] that [Child name]’s fees balance of [Amount owed] is still unpaid. Report cards are held until it is cleared.',
      },
      { kind: 'action', action: 'hold-report' },
    ],
  },
  'absence-alert': {
    stat: '3 students absent 3 days or more right now',
    trigger: { kind: 'absent', value: 3 },
    audience: 'all',
    steps: [
      {
        kind: 'message',
        to: 'parent',
        channels: ['sms'],
        text: 'Hello [Parent name], [Child name] has been absent from [School] for 3 days. Please contact the school office if anything is wrong.',
      },
      { kind: 'notify', to: 'form-teacher', text: '[Child name] in [Class] has missed 3 days in a row. Please follow up.' },
      { kind: 'action', action: 'log-record' },
    ],
  },
  'result-approval': {
    stat: '2 classes waiting on you · 1 published this term',
    trigger: { kind: 'scores-submitted' },
    audience: 'all',
    steps: [
      { kind: 'approval', who: 'hod' },
      { kind: 'approval', who: 'principal' },
      { kind: 'action', action: 'publish-results' },
      {
        kind: 'message',
        to: 'parent',
        channels: ['whatsapp'],
        text: 'Hello [Parent name], [Child name]’s First term report card is ready. Open the [School] parent portal to view it.',
      },
    ],
  },
  'admission-pipeline': {
    stat: 'No forms waiting',
    trigger: { kind: 'admission-form' },
    audience: 'all',
    steps: [
      { kind: 'notify', to: 'admissions', text: 'A new admission form is waiting for review.' },
      { kind: 'action', action: 'book-exam' },
      { kind: 'approval', who: 'principal' },
      {
        kind: 'message',
        to: 'parent',
        channels: ['email', 'whatsapp'],
        text: 'Dear [Parent name], we are pleased to offer [Child name] a place at [School]. Your offer letter is attached.',
      },
      { kind: 'action', action: 'invoice-fees' },
    ],
  },
  'staff-leave': {
    stat: '1 request waiting on you',
    trigger: { kind: 'leave-request' },
    audience: 'all',
    steps: [
      { kind: 'approval', who: 'hod' },
      { kind: 'approval', who: 'proprietor' },
      { kind: 'action', action: 'cover-task' },
    ],
  },
}

/** Words that fill in for each family when a message sends. */
export const PLACEHOLDERS = ['Parent name', 'Child name', 'Class', 'Amount owed', 'School'] as const
