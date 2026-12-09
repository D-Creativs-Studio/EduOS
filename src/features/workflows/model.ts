// Automations: what starts them (trigger), who they apply to, and the steps
// that run in order. Template-based automations share their on/off state with
// onboarding and the dashboard (state.workflows[templateId]); the rest of the
// definition lives in localStorage.
import { useSyncExternalStore } from 'react'
import type { StarterWorkflow } from '@/lib/workflows'
import { TEMPLATE_FLOWS } from './data'

/* ---------- Triggers ---------- */

export type TriggerKind =
  | 'fees-unpaid'
  | 'payment-received'
  | 'absent'
  | 'scores-submitted'
  | 'admission-form'
  | 'leave-request'
  | 'term-start'

interface TriggerDef {
  label: string
  /** A number the school picks, e.g. "after 7 days". */
  param?: { label: string; unit: string; min: number; max: number; initial: number }
  sentence: (n: number) => string
}

export const TRIGGERS: Record<TriggerKind, TriggerDef> = {
  'fees-unpaid': {
    label: 'Fees are unpaid after the due date',
    param: { label: 'Days after due date', unit: 'days', min: 1, max: 90, initial: 7 },
    sentence: (n) => `Fees are still unpaid ${n} ${n === 1 ? 'day' : 'days'} after the due date`,
  },
  'payment-received': {
    label: 'A fee payment is recorded',
    sentence: () => 'A fee payment is recorded',
  },
  absent: {
    label: 'A student is absent days in a row',
    param: { label: 'School days in a row', unit: 'days', min: 1, max: 10, initial: 3 },
    sentence: (n) => `A student is absent ${n} school ${n === 1 ? 'day' : 'days'} in a row`,
  },
  'scores-submitted': {
    label: 'A teacher submits a class’s scores',
    sentence: () => 'A teacher submits a class’s scores',
  },
  'admission-form': {
    label: 'An admission form is submitted',
    sentence: () => 'An admission form is submitted',
  },
  'leave-request': {
    label: 'A staff member requests leave',
    sentence: () => 'A staff member requests leave',
  },
  'term-start': {
    label: 'Before a new term starts',
    param: { label: 'Days before term', unit: 'days', min: 1, max: 30, initial: 7 },
    sentence: (n) => `${n} ${n === 1 ? 'day' : 'days'} before a new term starts`,
  },
}

export interface Trigger {
  kind: TriggerKind
  value?: number
}

export function triggerSentence(t: Trigger) {
  const def = TRIGGERS[t.kind]
  return def.sentence(t.value ?? def.param?.initial ?? 0)
}

/* ---------- Audience ---------- */

export type Audience = 'all' | 'junior' | 'senior' | 'JSS1' | 'JSS2' | 'JSS3' | 'SS1' | 'SS2' | 'SS3'

export const AUDIENCES: { value: Audience; label: string }[] = [
  { value: 'all', label: 'Everyone in the school' },
  { value: 'junior', label: 'Junior secondary (JSS1–3)' },
  { value: 'senior', label: 'Senior secondary (SS1–3)' },
  ...(['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'] as const).map((l) => ({
    value: l,
    label: `${l} only`,
  })),
]

/* ---------- Steps ---------- */

export type Channel = 'whatsapp' | 'sms' | 'email'
export const CHANNELS: { value: Channel; label: string }[] = [
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'sms', label: 'SMS' },
  { value: 'email', label: 'Email' },
]

export type Person =
  | 'parent'
  | 'form-teacher'
  | 'hod'
  | 'principal'
  | 'proprietor'
  | 'bursar'
  | 'admissions'

export const PEOPLE: { value: Person; label: string }[] = [
  { value: 'parent', label: 'The parent' },
  { value: 'form-teacher', label: 'The form teacher' },
  { value: 'hod', label: 'The head of department' },
  { value: 'principal', label: 'The principal' },
  { value: 'proprietor', label: 'The proprietor' },
  { value: 'bursar', label: 'The bursar' },
  { value: 'admissions', label: 'The admissions office' },
]
const personLabel = (p: Person) =>
  PEOPLE.find((x) => x.value === p)!.label.replace(/^The /, '')

export type ActionKind =
  | 'hold-report'
  | 'publish-results'
  | 'log-record'
  | 'invoice-fees'
  | 'book-exam'
  | 'cover-task'

export const ACTIONS: { value: ActionKind; label: string }[] = [
  { value: 'hold-report', label: 'Hold the report card until fees are paid' },
  { value: 'publish-results', label: 'Publish report cards to the parent portal' },
  { value: 'log-record', label: 'Log it on the student’s record' },
  { value: 'invoice-fees', label: 'Send the first term invoice' },
  { value: 'book-exam', label: 'Book an entrance exam slot' },
  { value: 'cover-task', label: 'Create a cover task and update the timetable' },
]

export type Step =
  | { id: string; kind: 'message'; to: Person; channels: Channel[]; text: string }
  | { id: string; kind: 'wait'; days: number }
  | { id: string; kind: 'approval'; who: Person }
  | { id: string; kind: 'notify'; to: Person; text: string }
  | { id: string; kind: 'action'; action: ActionKind }

export type StepKind = Step['kind']
export type StepInput = Step extends infer S ? (S extends Step ? Omit<S, 'id'> : never) : never

export const STEP_KINDS: { kind: StepKind; label: string; hint: string }[] = [
  { kind: 'message', label: 'Send a message', hint: 'WhatsApp, SMS or email' },
  { kind: 'wait', label: 'Wait', hint: 'Pause before the next step' },
  { kind: 'approval', label: 'Ask for approval', hint: 'Stops if they say no' },
  { kind: 'notify', label: 'Notify staff', hint: 'A note inside EduOS' },
  { kind: 'action', label: 'Do something in EduOS', hint: 'Hold, publish, log…' },
]

export const STEP_EYEBROW: Record<StepKind, string> = {
  message: 'Send',
  wait: 'Wait',
  approval: 'Approve',
  notify: 'Notify',
  action: 'Then',
}

export function newStep(kind: StepKind): Step {
  const id = uid()
  switch (kind) {
    case 'message':
      return { id, kind, to: 'parent', channels: ['whatsapp'], text: '' }
    case 'wait':
      return { id, kind, days: 3 }
    case 'approval':
      return { id, kind, who: 'principal' }
    case 'notify':
      return { id, kind, to: 'form-teacher', text: '' }
    case 'action':
      return { id, kind, action: 'log-record' }
  }
}

export function stepSummary(s: Step) {
  switch (s.kind) {
    case 'message': {
      const ch = s.channels.map((c) => CHANNELS.find((x) => x.value === c)!.label)
      const via = ch.length ? ch.join(' and ') : 'no channel yet'
      return `${via} to ${personLabel(s.to)}`
    }
    case 'wait':
      return `${s.days} ${s.days === 1 ? 'day' : 'days'}`
    case 'approval':
      return `${capital(personLabel(s.who))} checks and approves`
    case 'notify':
      return `Note to ${personLabel(s.to)}`
    case 'action':
      return ACTIONS.find((a) => a.value === s.action)!.label
  }
}

export function stepProblem(s: Step) {
  if (s.kind === 'message') {
    if (!s.channels.length) return 'Pick at least one way to send it.'
    if (!s.text.trim()) return 'Write the message.'
  }
  if (s.kind === 'notify' && !s.text.trim()) return 'Write the note.'
  if (s.kind === 'wait' && !(s.days >= 1)) return 'Wait at least 1 day.'
  return null
}

/* ---------- Automations ---------- */

export interface Automation {
  id: string
  name: string
  /** Set when it started from a template; its on/off lives in onboarding state. */
  templateId?: string
  on: boolean
  trigger: Trigger | null
  audience: Audience
  steps: Step[]
}

export function blankAutomation(): Automation {
  return { id: uid(), name: 'Untitled automation', on: false, trigger: null, audience: 'all', steps: [] }
}

export function fromTemplate(t: StarterWorkflow): Automation {
  const flow = TEMPLATE_FLOWS[t.id]
  return {
    id: `tpl-${t.id}`,
    name: t.name,
    templateId: t.id,
    on: false,
    trigger: flow ? { ...flow.trigger } : null,
    audience: flow?.audience ?? 'all',
    // Stable ids, so a not-yet-saved template doesn't look edited on re-render.
    steps: (flow?.steps ?? []).map((s, i) => ({ ...s, id: `${t.id}-${i}` }) as Step),
  }
}

export function automationProblems(a: Automation) {
  const out: string[] = []
  if (!a.name.trim()) out.push('Give it a name.')
  if (!a.trigger) out.push('Choose what starts it.')
  if (!a.steps.length) out.push('Add at least one step.')
  a.steps.forEach((s, i) => {
    const p = stepProblem(s)
    if (p) out.push(`Step ${i + 1}: ${p}`)
  })
  return out
}

/* ---------- Store ---------- */

const KEY = 'eduos.automations.v1'
const listeners = new Set<() => void>()
let cache: Automation[] = load()

function load(): Automation[] {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Automation[]) : []
  } catch {
    return []
  }
}

function commit(next: Automation[]) {
  cache = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Storage full or blocked: keep it for this session.
  }
  listeners.forEach((l) => l())
}

export function useAutomations() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => cache,
  )
}

export function saveAutomation(a: Automation) {
  const i = cache.findIndex((x) => x.id === a.id)
  commit(i === -1 ? [...cache, a] : cache.map((x) => (x.id === a.id ? a : x)))
}

export function removeAutomation(id: string) {
  commit(cache.filter((x) => x.id !== id))
}

/* ---------- Helpers ---------- */

function uid() {
  return Math.random().toString(36).slice(2, 10)
}

function capital(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}
