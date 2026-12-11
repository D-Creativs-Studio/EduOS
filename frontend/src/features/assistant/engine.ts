/**
 * The EduOS assistant's brain for the preview.
 *
 * It reads a plain-English request, answers from the school's own data on
 * this device, and offers actions (assign students, reset a password, turn a
 * workflow on…) that run only after the admin confirms. Everything goes
 * through `respond`, so a server-side AI model can replace this file later
 * without touching the chat screen.
 */
import { CLASSES } from '@/features/classes/data'
import { assignToClass, removeFromClass } from '@/features/classes/roster'
import type { Pupil } from '@/features/classes/roster'
import { DEBTORS, TERM_TOTALS, naira, nairaCompact } from '@/features/fees/data'
import type { OnboardingState } from '@/features/onboarding/state'
import type { StaffMember } from '@/features/staff/data'
import { makeTempPassword, updateStaff } from '@/features/staff/store'
import { STUDENT_TOTALS, findStudent } from '@/features/students/data'
import { KPIS } from '@/features/dashboard/data'
import { NAV_SECTIONS } from '@/lib/nav'
import type { ThemePref } from '@/lib/theme'
import { STARTER_WORKFLOWS } from '@/lib/workflows'
import { screenReply } from './screen-help'
import type { ScreenSnapshot } from './screen'

export interface ReplyItem {
  title: string
  sub?: string
  to?: string
}

export interface ReplyAction {
  /** What will happen, shown on the confirm card. */
  summary: string
  confirmLabel: string
  /** Does the work and says what happened. */
  run: () => Reply
}

export interface Reply {
  text: string
  items?: ReplyItem[]
  /** "and 16 more" under a cut-down list. */
  more?: string
  links?: { label: string; to: string }[]
  action?: ReplyAction
  /** Monospace value worth copying, e.g. a new password. */
  code?: string
  suggestions?: string[]
  /** The built-in assistant didn't understand: EduOS AI (Gemini) may answer instead. */
  fallback?: boolean
}

export interface AssistantContext {
  roster: Pupil[]
  staff: StaffMember[]
  school: OnboardingState
  setWorkflow: (id: string, on: boolean) => void
  setTheme: (pref: ThemePref) => void
  navigate: (to: string) => void
  /** What the admin is looking at when they ask. */
  screen?: ScreenSnapshot
}

export const STARTERS = [
  'Who owes fees?',
  'Assign the new admissions to JSS1 A',
  'Which staff haven’t signed in yet?',
  'Turn on the absence alert',
]

/* ---------- Matching helpers ---------- */

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const squash = (s: string) => norm(s).replace(/ /g, '')
const has = (text: string, ...patterns: RegExp[]) => patterns.some((p) => p.test(text))
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const classLink = (cls: string) => `/app/classes/${encodeURIComponent(cls)}`

/** Classes named in the text, in the order they appear. */
/**
 * Writes class names the way EduOS stores them: "JS1", "J.S.S 1", "jss one"
 * become JSS1; "SSS2", "S.S 2", "ss two" become SS2.
 */
function canonClasses(text: string) {
  const nums: Record<string, string> = { one: '1', two: '2', three: '3' }
  return text
    .replace(/\bj\.?\s*s\.?\s*s?\.?\s*(one|two|three|[1-3])\b/gi, (_, n: string) => `JSS${nums[n.toLowerCase()] ?? n}`)
    .replace(/\bs\.?\s*s\.?\s*s?\.?\s*(one|two|three|[1-3])\b/gi, (_, n: string) => `SS${nums[n.toLowerCase()] ?? n}`)
}

/** Levels named in the text ("JSS1", "SS2"), whether or not an arm is given. */
function findLevels(text: string) {
  const found = canonClasses(text).toUpperCase().match(/\b(JSS|SS)[1-3]\b/g) ?? []
  return [...new Set(found)]
}

function findClasses(text: string) {
  const t = squash(canonClasses(text))
  return CLASSES.map((c) => ({ c, at: t.indexOf(squash(c.name)) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((x) => x.c.name)
}

/** Students named in the text: full names, or a first name only one student has. */
function findPupils(text: string, roster: Pupil[]) {
  const t = ` ${norm(text)} `
  const full = roster.filter((p) => t.includes(` ${norm(p.name)} `))
  if (full.length) return full
  const words = new Set(norm(text).split(' '))
  const byFirst = new Map<string, Pupil[]>()
  for (const p of roster) {
    const first = norm(p.name).split(' ')[0]
    byFirst.set(first, [...(byFirst.get(first) ?? []), p])
  }
  return [...words].flatMap((w) => {
    const hits = byFirst.get(w)
    return hits && hits.length === 1 ? hits : []
  })
}

/** Staff named with their title or full name ("Mrs. Obi", "Adaeze Okonkwo"). */
function findStaff(text: string, staff: StaffMember[]) {
  const t = ` ${norm(text)} `
  return staff.filter((s) => {
    const n = norm(s.name)
    const bare = n.replace(/^(mr|mrs|miss|ms|dr) /, '')
    return t.includes(` ${n} `) || (bare.includes(' ') && t.includes(` ${bare} `))
  })
}

function findWorkflow(text: string) {
  const t = norm(text)
  return STARTER_WORKFLOWS.find((w) => {
    const words = norm(w.name).split(' ').filter((x) => x.length > 3 && x !== 'ladder')
    return words.length > 0 && words.every((x) => t.includes(x.replace(/s$/, '')))
  })
}

function capped<T>(list: T[], map: (x: T) => ReplyItem, max = 8) {
  return {
    items: list.slice(0, max).map(map),
    more: list.length > max ? `and ${list.length - max} more` : undefined,
  }
}

/* ---------- Replies ---------- */

function help(): Reply {
  return {
    text: 'I can look things up and make changes for you. Try one of these:',
    suggestions: ['What can I do here?', 'Who owes fees?', 'Move Adaeze Nwosu to SS3 Science'],
  }
}

export function respond(input: string, ctx: AssistantContext): Reply {
  const text = input.trim()
  const t = norm(text)
  const { roster, staff, school } = ctx
  const classes = findClasses(text)
  const pupils = findPupils(text, roster)
  const people = findStaff(text, staff)

  // Questions about the current screen: errors on it, or what it is for.
  const onScreen = ctx.screen ? screenReply(t, ctx.screen) : null
  if (onScreen) return onScreen

  if (!t || has(t, /^(hi|hello|hey|good (morning|afternoon|evening))\b/, /\bhelp\b/, /what can you do/)) {
    const first = school.account.fullName.trim().split(/\s+/)[0]
    const greet = has(t, /^(hi|hello|hey|good)/)
    const reply = help()
    return greet ? { ...reply, text: `Hello${first ? ` ${first}` : ''}! ${reply.text}` } : reply
  }

  // Appearance
  if (has(t, /\bdark (mode|theme)\b/, /\blight (mode|theme)\b/)) {
    const dark = /\bdark\b/.test(t) && !/\b(off|disable)\b/.test(t)
    ctx.setTheme(dark ? 'dark' : 'light')
    return { text: `Done. EduOS is in ${dark ? 'dark' : 'light'} mode now. You can change it any time from your account menu.` }
  }

  // School ID
  if (has(t, /school (id|code|number)/)) {
    return {
      text: `${school.account.schoolName || 'Your school'}’s School ID is below. Every staff ID starts with its last six characters.`,
      code: school.schoolId,
      links: [{ label: 'Open School details', to: '/app/school' }],
    }
  }

  // ---- Messages ----

  if (has(t, /\b(send|write|draft|post|tell|announce|broadcast|message)\b/) && has(t, /\b(parents?|message|announcement|everyone|staff)\b/)) {
    const said = text.split(/:\s*|\bsaying\b\s*|\bthat\b\s+/i).slice(1).join(': ').trim()
    const to = `/app/messages?compose=1${said ? `&text=${encodeURIComponent(said)}` : ''}`
    return {
      text: said
        ? 'I’ve drafted it. Check who it goes to and how (SMS, WhatsApp), then send it.'
        : 'Opening a new announcement. Tell me the message next time and I’ll draft it for you, e.g. “Send parents a message: Mid-term break starts Friday”.',
      code: said || undefined,
      action: {
        summary: said ? 'Open the draft to review and send' : 'Open a new announcement',
        confirmLabel: 'Open draft',
        run: () => {
          ctx.navigate(to)
          return { text: 'It’s open on the Messages page. Nothing is sent until you press Send.' }
        },
      },
    }
  }

  // ---- Students and classes ----

  const wantsNew = has(t, /new admission/, /unassigned/, /not in a class/, /(aren.?t|isn.?t|are not|is not) in a class/, /without a class/, /no class/)

  if (has(t, /\b(assign|move|put|add|transfer|enrol|enroll|place)\b/) && classes.length && (pupils.length || wantsNew)) {
    const to = classes[classes.length - 1]
    const who = wantsNew && !pupils.length ? roster.filter((p) => !p.cls) : pupils.filter((p) => p.cls !== to)
    if (!who.length) {
      return {
        text: wantsNew
          ? 'Every student is already in a class, so there’s no one to assign.'
          : `${pupils.map((p) => p.name).join(', ')} ${pupils.length === 1 ? 'is' : 'are'} already in ${to}.`,
        links: [{ label: `Open ${to} register`, to: classLink(to) }],
      }
    }
    const one = who.length === 1 ? who[0] : null
    return {
      text: one
        ? `${one.name} is ${one.cls ? `in ${one.cls}` : 'not in a class yet'}. Shall I move them to ${to}?`
        : `I found ${plural(who.length, 'student')} to put in ${to}:`,
      ...(one ? {} : capped(who, (p) => ({ title: p.name, sub: p.cls ? `Now in ${p.cls}` : 'New admission' }))),
      action: {
        summary: one ? `Move ${one.name}${one.cls ? ` from ${one.cls}` : ''} to ${to}` : `Assign ${plural(who.length, 'student')} to ${to}`,
        confirmLabel: one ? 'Move' : `Assign ${who.length}`,
        run: () => {
          assignToClass(who.map((p) => p.id), to)
          return {
            text: `Done. ${one ? `${one.name} is` : `${plural(who.length, 'student')} are`} now in ${to}. Their parents will see the new class on the parent portal.`,
            links: [{ label: `Open ${to} register`, to: classLink(to) }],
          }
        },
      },
    }
  }

  if (has(t, /\b(remove|take out|unassign)\b/) && pupils.length && !has(t, /\bstaff\b/)) {
    const p = pupils[0]
    if (!p.cls) return { text: `${p.name} isn’t in a class right now.` }
    return {
      text: `${p.name} is in ${p.cls}. Remove them from the class? They’ll be listed as waiting for a class.`,
      action: {
        summary: `Remove ${p.name} from ${p.cls}`,
        confirmLabel: 'Remove',
        run: () => {
          const from = p.cls
          removeFromClass(p.id)
          return { text: `Done. ${p.name} is no longer in ${from}.`, links: [{ label: `Open ${from} register`, to: classLink(from) }] }
        },
      },
    }
  }

  if (wantsNew && !classes.length) {
    const waiting = roster.filter((p) => !p.cls)
    if (!waiting.length) return { text: 'Every student is in a class. Nice.' }
    return {
      text: `${plural(waiting.length, 'new admission is', 'new admissions are')} waiting for a class:`,
      ...capped(waiting, (p) => ({ title: p.name, sub: p.parent })),
      suggestions: [`Assign the new admissions to ${CLASSES[0].name}`],
    }
  }

  if (has(t, /\b(take|mark|open|start)\b.*\b(attendance|register|roll)\b/) && has(t, /attendance|roll call/) && classes.length) {
    const cls = classes[0]
    ctx.navigate(`/app/attendance/take?class=${encodeURIComponent(cls)}`)
    return { text: `Opening today’s attendance for ${cls}.` }
  }

  if (classes.length && (has(t, /\b(who|list|show|students|pupils|register|class list|in)\b/) || t === norm(classes[0]))) {
    const cls = classes[0]
    const arm = CLASSES.find((c) => c.name === cls)
    const members = roster.filter((p) => p.cls === cls).sort((a, b) => a.name.localeCompare(b.name))
    return {
      text: `${cls} has ${plural(members.length, 'student')}${arm ? `. Form teacher: ${arm.teacher}` : ''}.`,
      ...capped(members, (p) => ({
        title: p.name,
        sub: p.parent,
        to: findStudent(p.id) ? `/app/students/${p.id}` : undefined,
      })),
      links: [{ label: `Open ${cls} register`, to: classLink(cls) }],
    }
  }

  if (pupils.length && has(t, /\b(find|who is|where is|show|look up|details|info|about)\b/)) {
    const p = pupils[0]
    return {
      text: `${p.name} is ${p.cls ? `in ${p.cls}` : 'not in a class yet'}. Parent: ${p.parent}${p.phone ? `, ${p.phone}` : ' (no phone yet)'}.`,
      links: [
        ...(findStudent(p.id) ? [{ label: 'Open their record', to: `/app/students/${p.id}` }] : []),
        ...(p.cls ? [{ label: `Open ${p.cls} register`, to: classLink(p.cls) }] : []),
      ],
    }
  }

  if (has(t, /how many (students|pupils|children|kids)/, /\b(students|pupils) (are )?in\b/, /\bclass size\b/)) {
    // One class arm, a whole level ("JSS1"), or the whole school.
    const levels = findLevels(text)
    const arms = classes.length
      ? CLASSES.filter((c) => classes.includes(c.name))
      : CLASSES.filter((c) => levels.includes(c.level))
    if (arms.length) {
      const total = arms.reduce((n, c) => n + c.students, 0)
      const label = classes.length === 1 ? classes[0] : levels.length === 1 && !classes.length ? levels[0] : 'Those classes'
      return {
        text:
          arms.length === 1
            ? `${arms[0].name} has ${plural(total, 'student')}. Class teacher: ${arms[0].teacher}.`
            : `${label} has ${plural(total, 'student')} across ${plural(arms.length, 'arm')}:`,
        items:
          arms.length > 1
            ? arms.map((c) => ({ title: `${c.name} · ${plural(c.students, 'student')}`, sub: `Class teacher: ${c.teacher}`, to: classLink(c.name) }))
            : undefined,
        links: arms.length === 1 ? [{ label: `Open ${arms[0].name}`, to: classLink(arms[0].name) }] : [{ label: 'Open Classes', to: '/app/classes' }],
      }
    }
    if (levels.length) {
      // They named a level the school doesn't have on EduOS yet.
      const have = [...new Set(CLASSES.map((c) => c.level))].join(', ')
      return {
        text: `I can’t find ${levels.join(' or ')} on EduOS yet. The classes set up so far are in ${have}.`,
        links: [{ label: 'Open Classes', to: '/app/classes' }],
      }
    }
    return {
      text: `${school.account.schoolName || 'Your school'} has ${STUDENT_TOTALS.all} students across ${CLASSES.length} classes. ${STUDENT_TOTALS.new} joined this term.`,
      links: [{ label: 'Open Students', to: '/app/students' }],
    }
  }

  // ---- Staff ----

  if (people.length && has(t, /\breset\b/, /\bnew password\b/, /\bforgot\b/)) {
    const s = people[0]
    return {
      text: `I’ll give ${s.name} a new one-time password. They’ll choose their own the next time they sign in.`,
      action: {
        summary: `Reset ${s.name}’s password`,
        confirmLabel: 'Reset password',
        run: () => {
          const pw = makeTempPassword()
          updateStaff(s.id ?? s.name, {
            tempPassword: pw,
            details: { ...s.details, passwordReset: new Date().toISOString() },
          })
          return {
            text: `Done. Give ${s.name} this one-time password. It works once, then they set their own.`,
            code: pw,
            links: [{ label: 'Open their profile', to: `/app/staff/${s.id}` }],
          }
        },
      },
    }
  }

  if (people.length && has(t, /\bleave\b/)) {
    const s = people[0]
    const back = has(t, /\b(back|return|returned|resume|resumed|off leave|end)\b/)
    if (back && s.status !== 'leave') return { text: `${s.name} isn’t on leave.` }
    if (!back && s.status === 'leave') return { text: `${s.name} is already on leave.` }
    return {
      text: back ? `Mark ${s.name} as back from leave?` : `Put ${s.name} on leave? Their classes will show as needing cover.`,
      action: {
        summary: back ? `${s.name} is back from leave` : `Put ${s.name} on leave`,
        confirmLabel: back ? 'Mark as back' : 'Put on leave',
        run: () => {
          updateStaff(s.id ?? s.name, { status: back ? 'active' : 'leave' })
          return { text: `Done. ${s.name} is ${back ? 'back' : 'on leave'}.`, links: [{ label: 'Open their profile', to: `/app/staff/${s.id}` }] }
        },
      },
    }
  }

  if (people.length && has(t, /\b(resend|send)\b.*\blogin\b/)) {
    const s = people[0]
    return {
      text: `Send ${s.name}’s login details again to ${s.email ?? s.contact}?`,
      action: {
        summary: `Email ${s.name} their login details`,
        confirmLabel: 'Send login',
        run: () => {
          updateStaff(s.id ?? s.name, { details: { ...s.details, loginSent: new Date().toISOString() } })
          return { text: `Sent. ${s.name} will get their login details by email.` }
        },
      },
    }
  }

  if (has(t, /\b(register|add|new|hire|invite)\b.*\b(staff|teacher|bursar|principal|hod)\b/)) {
    ctx.navigate('/app/staff/register')
    return { text: 'Opening the staff registration form. Their Staff ID is assigned automatically, and their login is emailed to them.' }
  }

  if (has(t, /(not|yet to|haven ?t|havent|never) (signed|sign|logged|log)/, /pending (login|invite)/)) {
    const waiting = staff.filter((s) => s.status === 'invited')
    if (!waiting.length) return { text: 'Everyone has signed in at least once.' }
    return {
      text: `${plural(waiting.length, 'person hasn’t', 'people haven’t')} signed in yet:`,
      ...capped(waiting, (s) => ({ title: s.name, sub: s.role, to: `/app/staff/${s.id}` })),
      suggestions: waiting[0] ? [`Resend ${waiting[0].name}’s login`] : undefined,
    }
  }

  if (has(t, /on leave/, /who.*away/)) {
    const away = staff.filter((s) => s.status === 'leave')
    return away.length
      ? { text: `${plural(away.length, 'person is', 'people are')} on leave:`, ...capped(away, (s) => ({ title: s.name, sub: s.role, to: `/app/staff/${s.id}` })) }
      : { text: 'No one is on leave right now.' }
  }

  if (people.length) {
    const s = people[0]
    return {
      text: `${s.name} · ${s.role}${s.staffId ? ` · ${s.staffId}` : ''}. ${s.classes}. Status: ${s.status === 'invited' ? 'hasn’t signed in yet' : s.status === 'leave' ? 'on leave' : 'active'}.`,
      links: [{ label: 'Open their profile', to: `/app/staff/${s.id}` }],
      suggestions: [`Reset ${s.name}’s password`, `Put ${s.name} on leave`],
    }
  }

  if (has(t, /how many (staff|teachers|workers|employees)/, /\bstaff (count|list)\b/)) {
    const teachers = staff.filter((s) => s.group === 'teacher').length
    return { text: `You have ${plural(staff.length, 'staff member')} on EduOS, ${teachers} of them teachers.`, links: [{ label: 'Open Staff', to: '/app/staff' }] }
  }

  // ---- Workflows ----

  const flow = findWorkflow(text)
  if (flow && has(t, /\b(turn|switch) (on|off)\b/, /\b(enable|activate|start|disable|stop|pause|deactivate)\b/)) {
    const on = !has(t, /\b(off|disable|stop|pause|deactivate)\b/)
    const now = Boolean(school.workflows[flow.id])
    if (on === now) return { text: `${flow.name} is already ${on ? 'on' : 'off'}.` }
    return {
      text: on ? `${flow.name}: ${flow.summary}` : `Turn off ${flow.name}? It stops running until you turn it back on.`,
      action: {
        summary: `${on ? 'Turn on' : 'Turn off'} ${flow.name}`,
        confirmLabel: on ? 'Turn on' : 'Turn off',
        run: () => {
          ctx.setWorkflow(flow.id, on)
          return { text: `Done. ${flow.name} is ${on ? 'on' : 'off'}.`, links: [{ label: 'Open Workflows', to: '/app/workflows' }] }
        },
      },
    }
  }

  if (has(t, /\bworkflows?\b/, /\bautomations?\b/)) {
    return {
      text: 'Here are your starter workflows:',
      items: STARTER_WORKFLOWS.map((w) => ({ title: `${w.name} · ${school.workflows[w.id] ? 'On' : 'Off'}`, sub: w.trigger })),
      links: [{ label: 'Open Workflows', to: '/app/workflows' }],
      suggestions: STARTER_WORKFLOWS.filter((w) => !school.workflows[w.id]).slice(0, 2).map((w) => `Turn on ${w.name}`),
    }
  }

  // ---- Fees ----

  if (has(t, /\brecord\b.*\bpayment\b/, /\b(paid|payment) (of|for)\b/)) {
    ctx.navigate('/app/fees?record=1')
    return { text: 'Opening Record a payment. Pick the family and amount, and the receipt goes to them on WhatsApp.' }
  }

  if (has(t, /\bremind/)) {
    return {
      text: `${TERM_TOTALS.familiesOwing} families still owe fees. You can send them a WhatsApp reminder from Fees, or turn on the Fee reminder ladder to do it automatically.`,
      links: [{ label: 'Open Fees', to: '/app/fees' }],
      suggestions: ['Turn on the fee reminder ladder'],
    }
  }

  if (has(t, /\b(owe|owes|owing|debtors?|outstanding|unpaid|balance|defaulters?)\b/)) {
    const top = [...DEBTORS].sort((a, b) => b.owing - a.owing)
    return {
      text: `${TERM_TOTALS.familiesOwing} families owe ${nairaCompact(TERM_TOTALS.billed - TERM_TOTALS.collected)} in total this term. The largest balances:`,
      ...capped(top, (d) => ({ title: `${d.family} · ${naira(d.owing)}`, sub: `${d.children} · ${d.daysLate} days late` }), 6),
      links: [{ label: 'Open Fees', to: '/app/fees' }],
      suggestions: ['Send fee reminders'],
    }
  }

  if (has(t, /\b(collected|revenue|income|fees? (paid|summary)|how much)\b/)) {
    const pct = Math.round((TERM_TOTALS.collected / TERM_TOTALS.billed) * 100)
    return {
      text: `This term you’ve collected ${nairaCompact(TERM_TOTALS.collected)} of ${nairaCompact(TERM_TOTALS.billed)} billed (${pct}%). Today: ${nairaCompact(TERM_TOTALS.collectedToday)} from ${TERM_TOTALS.paymentsToday} payments.`,
      links: [{ label: 'Open Fees', to: '/app/fees' }],
    }
  }

  // ---- Attendance ----

  if (has(t, /\b(attendance|absent|present)\b/)) {
    if (classes.length) {
      ctx.navigate(`/app/attendance/take?class=${encodeURIComponent(classes[0])}`)
      return { text: `Opening today’s attendance for ${classes[0]}.` }
    }
    const k = KPIS.find((x) => x.label.startsWith('Attendance'))
    return { text: `Attendance today is ${k?.value ?? 'not in yet'} (${k?.note ?? ''}).`, links: [{ label: 'Open Attendance', to: '/app/attendance' }] }
  }

  // ---- Results ----

  if (has(t, /report card/)) {
    ctx.navigate('/app/results/template')
    return { text: 'Opening the report card template.' }
  }
  if (has(t, /\bresults?\b/, /\bscores?\b/, /\bapprov/)) {
    return { text: '2 results are waiting for your approval: SS2 Science and JSS3 B.', links: [{ label: 'Open Results', to: '/app/results' }, { label: 'Open Approvals', to: '/app/approvals' }] }
  }

  // ---- Go somewhere ----

  const page = NAV_SECTIONS.flatMap((s) => s.items).find((i) => t.includes(norm(i.label)) || (i.label === 'Overview' && has(t, /\b(dashboard|home)\b/)))
  if (page) {
    ctx.navigate(page.to)
    return { text: `Opening ${page.label}.` }
  }

  return {
    text: 'Sorry, I didn’t catch that. I can help with classes, students, staff, fees, workflows and announcements. Try one of these:',
    suggestions: STARTERS,
    fallback: true,
  }
}
