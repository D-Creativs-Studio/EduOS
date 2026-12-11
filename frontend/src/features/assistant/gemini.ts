// Asks EduOS AI on the server (api/ai.ts → Gemini) for questions the
// built-in assistant can't answer. Returns null when the server isn't set up
// (no GEMINI_API_KEY), is busy or can't be reached, so the caller can fall
// back to its own reply.

import type { Pupil } from '@/features/classes/roster'
import type { OnboardingState } from '@/features/onboarding/state'
import type { StaffMember } from '@/features/staff/data'
import { STARTER_WORKFLOWS } from '@/lib/workflows'
import type { AiFile } from './attachments'
import type { ScreenSnapshot } from './screen'

export interface ChatTurn {
  role: 'user' | 'model'
  text: string
}

/** A short, factual summary of the school for the model to answer from. */
export function schoolContext({
  school,
  roster,
  staff,
  screen,
}: {
  school: OnboardingState
  roster: Pupil[]
  staff: StaffMember[]
  screen?: ScreenSnapshot
}) {
  const byClass = new Map<string, number>()
  for (const p of roster) {
    const key = p.cls || 'Not in a class yet'
    byClass.set(key, (byClass.get(key) ?? 0) + 1)
  }
  const workflowsOn = STARTER_WORKFLOWS.filter((w) => school.workflows[w.id]).map((w) => w.name)

  const lines = [
    `School: ${school.account.schoolName || 'not set'}${school.profile.type ? ` (${school.profile.type})` : ''}${
      school.profile.city ? `, ${[school.profile.city, school.profile.state].filter(Boolean).join(', ')}` : ''
    }`,
    `Admin asking: ${school.account.fullName || 'the proprietor'}`,
    `Session and term: ${school.term.session || 'not set'}, ${school.term.term || 'not set'} term`,
    `Verified school: ${school.kyc && Object.values(school.kyc).every((r) => r.status === 'approved') ? 'yes' : 'not yet'}`,
    `Students: ${roster.length}. By class: ${[...byClass].map(([c, n]) => `${c} ${n}`).join(', ') || 'none'}`,
    `Staff: ${staff.length}. ${staff
      .slice(0, 25)
      .map((s) => `${s.name} (${s.role})`)
      .join('; ')}`,
    `Workflows switched on: ${workflowsOn.join(', ') || 'none'}`,
  ]
  if (screen) {
    lines.push(`Page open now: ${screen.page} (${screen.path})`)
    if (screen.dialog) lines.push(`Dialog open: ${screen.dialog}`)
    if (screen.alerts.length) lines.push(`Errors on screen: ${screen.alerts.join(' | ')}`)
    if (screen.fieldErrors.length) {
      lines.push(`Form problems: ${screen.fieldErrors.map((f) => `${f.field}: ${f.message}`).join(' | ')}`)
    }
    if (screen.notices.length) lines.push(`Notices on screen: ${screen.notices.join(' | ')}`)
  }
  return lines.join('\n')
}

export async function askGemini(question: string, context: string, history: ChatTurn[], files: AiFile[] = []) {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, context, history, files }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { text?: unknown }
    return typeof data.text === 'string' && data.text.trim() ? data.text.trim() : null
  } catch {
    return null
  }
}
