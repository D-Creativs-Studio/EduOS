import type { Reply } from './engine'
import type { ScreenSnapshot } from './screen'

/** A short guide to each page: what it's for and what people usually ask. */
const PAGE_HELP: { match: RegExp; about: string; tasks: string[]; ask: string[] }[] = [
  {
    match: /^\/app\/?$/,
    about: 'Overview is your school at a glance: students, fees collected and owed, today’s attendance, and anything waiting for your approval.',
    tasks: ['Review results and leave requests under “Needs your approval”', 'Click a class under “Fees by class” to see who owes', 'Turn workflows on or off from the Workflows card'],
    ask: ['Who owes fees?', 'What needs my approval?', 'How is attendance today?'],
  },
  {
    match: /^\/app\/school/,
    about: 'School holds your school’s profile, School ID, term dates, grading, branding and plan.',
    tasks: ['Edit the school details', 'Set the dates for each term under “Calendar and terms”', 'Change the grading scale or report card look'],
    ask: ['What’s our school ID?', 'Turn on dark mode', 'Show me the classes'],
  },
  {
    match: /^\/app\/students/,
    about: 'Students lists everyone enrolled, with their class, parent and fee status.',
    tasks: ['Search by name, class or parent', 'Open a student to see their timeline', 'Place new admissions in a class from Classes'],
    ask: ['Find Chidera Eze', 'Which students aren’t in a class?', 'How many students do we have?'],
  },
  {
    match: /^\/app\/staff\/(register|.+\/edit)/,
    about: 'This form registers a new staff member. EduOS gives them a Staff ID and a temporary password to sign in with.',
    tasks: ['Fill in the required fields (marked without “optional”)', 'Choose their role and classes', 'Send their login details when you save'],
    ask: ['What does this error mean?', 'Which staff haven’t signed in yet?', 'How many staff do we have?'],
  },
  {
    match: /^\/app\/staff/,
    about: 'Staff lists your teachers and workers, their roles, and whether they have signed in.',
    tasks: ['Register a new staff member', 'Reset a password or resend login details', 'Mark someone on leave'],
    ask: ['Which staff haven’t signed in yet?', 'Reset Mrs. Obi’s password', 'Who is on leave?'],
  },
  {
    match: /^\/app\/classes\/.+/,
    about: 'This is a class register: the students in this class. Assign new students here, or move someone to another class.',
    tasks: ['Use “Assign students” to add new admissions', 'Use a student’s menu to move or remove them', 'Take attendance for this class'],
    ask: ['Assign the new admissions to JSS1 A', 'Which students aren’t in a class?', 'Who is in SS2 Science?'],
  },
  {
    match: /^\/app\/classes/,
    about: 'Classes shows every class arm, its form teacher and how many students are in it.',
    tasks: ['Open a class register to assign students', 'See which classes are full', 'Take attendance for a class'],
    ask: ['Who is in SS2 Science?', 'Assign the new admissions to JSS1 A', 'How many students do we have?'],
  },
  {
    match: /^\/app\/attendance/,
    about: 'Attendance shows who is present today and which classes haven’t been marked yet.',
    tasks: ['Take the register for a class', 'Follow up on classes not marked', 'Look back at earlier days'],
    ask: ['How is attendance today?', 'Which classes haven’t marked attendance?', 'Turn on the absence alert'],
  },
  {
    match: /^\/app\/results/,
    about: 'Results tracks score entry for each class and lets you approve and publish report cards.',
    tasks: ['See which classes are still entering scores', 'Approve results to publish report cards', 'Change the report card template'],
    ask: ['What needs my approval?', 'Show me a report card', 'Who owes fees?'],
  },
  {
    match: /^\/app\/fees/,
    about: 'Fees shows what each family has paid and owes this term, and lets you record payments and send reminders.',
    tasks: ['Record a payment', 'Filter to see who owes', 'Send fee reminders to parents'],
    ask: ['Who owes fees?', 'How much have we collected?', 'Send fee reminders'],
  },
  {
    match: /^\/app\/workflows/,
    about: 'Workflows are automatic jobs, like texting parents when a child is absent or reminding families about fees.',
    tasks: ['Turn a workflow on or off', 'Start from a template', 'Build your own: when something happens, do something'],
    ask: ['Which workflows are on?', 'Turn on the absence alert', 'Turn on the fee reminder'],
  },
  {
    match: /^\/app\/approvals/,
    about: 'Approvals holds everything waiting for your decision: results, leave requests and fee discounts.',
    tasks: ['Pick an item to see the details', 'Approve, reject or send it back with a note', 'Check what you approved before'],
    ask: ['What needs my approval?', 'Who is on leave?', 'Who owes fees?'],
  },
  {
    match: /^\/app\/messages/,
    about: 'Messages is where you send announcements to parents and staff and read their replies.',
    tasks: ['Write a new message to a class, group or everyone', 'Filter by unread or sent', 'Reply to a parent'],
    ask: ['Send parents a message: School resumes on 12 January', 'Who owes fees?', 'Which staff haven’t signed in yet?'],
  },
  {
    match: /^\/app\/audit/,
    about: 'The audit log records who changed what and when, so nothing happens without a trace.',
    tasks: ['Search for a person or action', 'Filter by type of change', 'Export the log'],
    ask: ['What needs my approval?', 'Who owes fees?', 'Which staff haven’t signed in yet?'],
  },
]

function guideFor(path: string) {
  return PAGE_HELP.find((p) => p.match.test(path))
}

/** Plain advice for common form messages. */
function fixFor(message: string) {
  const m = message.toLowerCase()
  if (/required|enter|add|fill|can.?t be empty|missing/.test(m)) return 'Fill this in; it can’t be left empty.'
  if (/email/.test(m)) return 'Use a full email address, like name@school.ng.'
  if (/phone|number/.test(m)) return 'Use digits only, for example 0803 123 4567.'
  if (/password/.test(m)) return 'Make the password longer and mix letters with numbers.'
  if (/date|before|after|end|start/.test(m)) return 'Check the dates: the end must come after the start.'
  if (/match/.test(m)) return 'The two entries must be exactly the same.'
  if (/choose|select|pick/.test(m)) return 'Pick an option from the list.'
  if (/already|taken|exists|duplicate/.test(m)) return 'This is already in use; try a different one.'
  return 'Correct this field and try again.'
}

const where = (s: ScreenSnapshot) => (s.dialog ? `the “${s.dialog}” window` : `the ${s.page} page`)

const ERROR_WORDS =
  /\b(error|errors|wrong|problem|issue|not working|isn.?t working|can.?t (save|submit|continue|proceed)|cannot|won.?t|fail(ed|ing)?|stuck|red (text|message|box)|what does (this|that|it) (mean|say)|explain (this|the|that) (error|message|warning))\b/

const SCREEN_WORDS =
  /\b((this|current) (page|screen|form|window)|where am i|what can i do here|what is this|what.?s this|how do i use (this|it)|help (me )?(here|with this)|explain (this|the) (page|screen)|what am i looking at|what should i do (here|now|next))\b/

/**
 * Answers questions about what is on screen. Returns null when the question
 * is about something else, so the main engine can answer it.
 */
export function screenReply(t: string, screen: ScreenSnapshot): Reply | null {
  const guide = guideFor(screen.path)

  if (ERROR_WORDS.test(t)) {
    const { fieldErrors, alerts, notices } = screen
    if (fieldErrors.length || alerts.length) {
      const all = [
        ...fieldErrors.map((e) => ({ title: `${e.field}: ${e.message}`, sub: fixFor(e.message) })),
        ...alerts.map((a) => ({ title: a, sub: fixFor(a) })),
      ]
      const n = all.length
      return {
        text: `I can see ${n === 1 ? 'one problem' : `${n} problems`} on ${where(screen)}:`,
        items: all.slice(0, 5),
        more: all.length > 5 ? `and ${all.length - 5} more, highlighted in red on the form` : undefined,
        suggestions: guide?.ask,
      }
    }
    if (notices.length) {
      return {
        text: `There are no errors on ${where(screen)}, but there ${notices.length === 1 ? 'is a notice' : 'are notices'} worth a look:`,
        items: notices.map((n) => ({ title: n })),
        suggestions: guide?.ask,
      }
    }
    return {
      text: `I don’t see any error messages on ${where(screen)} right now. If something isn’t working, tell me what you clicked and what happened, and I’ll help.`,
      suggestions: guide?.ask,
    }
  }

  if (SCREEN_WORDS.test(t)) {
    const issues = screen.fieldErrors.length + screen.alerts.length
    return {
      text: `${screen.dialog ? `You have the “${screen.dialog}” window open on ${screen.page}. ` : `You’re on ${screen.page}. `}${guide?.about ?? ''}${issues ? ` I can also see ${issues === 1 ? 'an error' : `${issues} errors`} here; ask me “what’s wrong?” and I’ll explain.` : ''}`,
      items: guide?.tasks.map((task) => ({ title: task })),
      suggestions: guide?.ask,
    }
  }

  return null
}
