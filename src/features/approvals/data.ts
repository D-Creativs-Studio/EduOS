// Demo data for the Approvals screen, from the EduOS design canvas.

export type ApprovalType = 'Results' | 'Leave' | 'Discount' | 'Admission'
export type ApprovalStatus = 'waiting' | 'approved' | 'rejected'

export interface Approval {
  id: string
  type: ApprovalType
  title: string
  meta: string
  when: string
  facts: [string, string][]
  chain: [string, string][]
  approveLabel: string
  status: ApprovalStatus
}

export const APPROVAL_ITEMS: Approval[] = [
  {
    id: 'r1', type: 'Results', title: 'SS2 Science results', meta: 'Submitted by Mr. Okafor · 9 of 9 subjects', when: 'Yesterday',
    facts: [['Students', '24'], ['Class average', '74.6'], ['Highest', 'Adaeze Nwosu · 87.8'], ['Below 50', '1 student']],
    chain: [['Mr. Okafor', 'Teacher · submitted Mon 7 Dec'], ['Mr. Okafor', 'HOD English · approved Mon 7 Dec'], ['You', 'Principal sign-off publishes report cards']],
    approveLabel: 'Approve and publish', status: 'waiting',
  },
  {
    id: 'r2', type: 'Results', title: 'JSS3 B results', meta: 'Submitted by Mrs. Obi · 12 of 12 subjects', when: 'Mon',
    facts: [['Students', '24'], ['Class average', '68.2'], ['Highest', 'Kosi Ani · 84.1'], ['Below 50', '3 students']],
    chain: [['Mrs. Obi', 'Teacher · submitted Sun 6 Dec'], ['Mrs. Obi', 'HOD Sciences · approved Mon 7 Dec'], ['You', 'Principal sign-off publishes report cards']],
    approveLabel: 'Approve and publish', status: 'waiting',
  },
  {
    id: 'l1', type: 'Leave', title: 'Miss Eze · 10 to 12 Dec', meta: 'Family event · 3 school days', when: 'Mon',
    facts: [['Days', '3 school days'], ['Cover', 'Mrs. Ogbu takes JSS1 A'], ['Leave used this term', '0 days'], ['Classes affected', 'JSS1 A English']],
    chain: [['Miss Eze', 'Teacher · requested Mon 7 Dec'], ['Mrs. Obi', 'HOD · approved Mon 7 Dec'], ['You', 'Final approval']],
    approveLabel: 'Approve leave', status: 'waiting',
  },
  {
    id: 'd1', type: 'Discount', title: 'Sibling discount · Eze family', meta: '10% off Obinna’s tuition', when: 'Fri',
    facts: [['Amount', '₦12,000'], ['Children in school', '2'], ['Requested by', 'Mrs. Nwankwo, Bursar'], ['Policy', 'Sibling 10%']],
    chain: [['Mrs. Nwankwo', 'Bursar · requested Fri 4 Dec'], ['You', 'Proprietor approves discounts']],
    approveLabel: 'Approve discount', status: 'waiting',
  },
  {
    id: 'h1', type: 'Admission', title: 'Admission · Kamsi Okoro', meta: 'JSS1 · passed entrance test (72%)', when: '1 Dec',
    facts: [['Class', 'JSS1 C'], ['Entrance test', '72%'], ['Parent', 'Mrs. Okoro'], ['Offer letter', 'Sent']],
    chain: [['Admissions', 'Form received 20 Nov'], ['Dr. Ibe', 'Principal · approved 1 Dec']],
    approveLabel: 'Approve', status: 'approved',
  },
  {
    id: 'h2', type: 'Discount', title: 'Fee waiver · Udeh family', meta: '50% off tuition', when: '28 Nov',
    facts: [['Amount', '₦72,500'], ['Reason', 'Hardship request'], ['Requested by', 'Mrs. Nwankwo, Bursar'], ['Policy', 'Case by case']],
    chain: [['Mrs. Nwankwo', 'Bursar · requested 26 Nov'], ['You', 'Rejected 28 Nov · offered a payment plan']],
    approveLabel: 'Approve', status: 'rejected',
  },
]
