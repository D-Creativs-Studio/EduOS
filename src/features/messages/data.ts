// Demo data for the Messages screen, from the EduOS design canvas.
// "{school}" is replaced with the school's name from onboarding.

export type ThreadType = 'Announcement' | 'Parent' | 'Staff' | 'Automated'

export interface ThreadMessage {
  from: 'me' | 'them'
  text: string
  meta: string
}

export interface Thread {
  id: string
  type: ThreadType
  title: string
  sub: string
  when: string
  unread?: boolean
  canReply: boolean
  flow?: string
  messages: ThreadMessage[]
}

export const THREADS: Thread[] = [
  {
    id: 't1', type: 'Parent', title: 'Mrs. Uche', when: '9:41am', unread: true, canReply: true,
    sub: 'Parent of Emeka Uche · SS2 Science',
    messages: [{ from: 'them', text: 'Good morning. Emeka has been sick since Thursday, that is why he has been absent. He will resume on Wednesday.', meta: 'Mrs. Uche · 9:41am' }],
  },
  {
    id: 't2', type: 'Announcement', title: 'End of First term', when: 'Yesterday', canReply: false,
    sub: 'Sent to all parents · 296 families · read by 214',
    messages: [{ from: 'me', text: 'Dear parents, First term ends on Tuesday 8 December. Report cards will be on the parent portal from Friday.', meta: 'You · In-app, SMS, WhatsApp · Yesterday 4:10pm' }],
  },
  {
    id: 't3', type: 'Staff', title: 'HODs', when: 'Yesterday', canReply: true,
    sub: 'Dr. Ibe, Mr. Okafor, Mrs. Obi',
    messages: [
      { from: 'them', text: 'All SS results are in except SS1 Arts. Mrs. Agu says Friday.', meta: 'Mr. Okafor · 2:15pm' },
      { from: 'me', text: 'Thanks. Please make sure SS1 Arts is in by Friday so we can publish before the weekend.', meta: 'You · 2:30pm' },
    ],
  },
  {
    id: 't4', type: 'Automated', title: 'Fee reminder · Obi family', when: 'Wed', canReply: false, flow: 'Fee reminder ladder',
    sub: 'Chukwuemeka Obi · JSS3 B',
    messages: [{ from: 'me', text: 'Good morning Mrs. Obi, this is {school}. Chukwuemeka’s First term fees have a balance of ₦120,000. You can pay by transfer or at the bursary. Thank you.', meta: 'Fee reminder ladder · WhatsApp · Wed 7:00am · delivered' }],
  },
  {
    id: 't5', type: 'Parent', title: 'Mr. Okeke', when: 'Mon', canReply: true,
    sub: 'Parent of Ebuka Okeke · JSS1 B',
    messages: [
      { from: 'them', text: 'Please can we pay the balance in two parts?', meta: 'Mr. Okeke · Mon 6:12pm' },
      { from: 'me', text: 'Yes. Pay half by 15 December and the rest by 10 January. The bursar will update your plan.', meta: 'You · Mon 6:40pm' },
    ],
  },
  {
    id: 't6', type: 'Staff', title: 'Miss Eze', when: 'Mon', canReply: true,
    sub: 'Teacher · JSS1 A',
    messages: [{ from: 'them', text: 'Thank you for approving my leave.', meta: 'Miss Eze · Mon 11:02am' }],
  },
  {
    id: 't7', type: 'Automated', title: 'Report cards ready · SS3 Science', when: '1 Dec', canReply: false, flow: 'Result approval',
    sub: '20 families',
    messages: [{ from: 'me', text: 'Hello, your child’s First term report card is ready. Open the {school} parent portal to view it.', meta: 'Result approval · In-app, SMS · 1 Dec · 20 delivered' }],
  },
]

export const AUDIENCES = [
  { id: 'school', label: 'Whole school', reach: 'About 330 people' },
  { id: 'parents', label: 'All parents', reach: '296 families' },
  { id: 'class', label: 'Parents of one class', reach: 'Pick a class' },
  { id: 'staff', label: 'Staff only', reach: '34 staff' },
] as const
