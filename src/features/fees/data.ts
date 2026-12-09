// Demo data for the Fees page, taken from the EduOS design canvas.
// Replace with API calls once the fees service exists.

export type PaymentStatus = 'none' | 'part'
export type PaymentMethod = 'Transfer' | 'POS' | 'Cash'

export interface Debtor {
  id: string
  family: string
  phone: string
  children: string
  billed: number
  owing: number
  daysLate: number
  lastReminder: string
  status: PaymentStatus
}

export interface Payment {
  id: string
  family: string
  method: PaymentMethod
  amount: number
  meta: string
}

export interface FeeItem {
  name: string
  scope: string
  amount: number
}

export const TERM_LABEL = 'First term 2026/27'
export const DUE_DATE_LABEL = '15 Oct'

/** Whole-school totals for the term, before anything recorded this session. */
export const TERM_TOTALS = {
  billed: 18_200_000,
  collected: 14_200_000,
  students: 412,
  families: 296,
  familiesOwing: 96,
  collectedToday: 265_000,
  paymentsToday: 4,
}

export const DEBTORS: Debtor[] = [
  { id: 'uche', family: 'Uche family', phone: '0805 555 0122', children: 'Emeka · SS2 Science', billed: 185_000, owing: 185_000, daysLate: 54, lastReminder: '2 Dec · WhatsApp', status: 'none' },
  { id: 'obi', family: 'Obi family', phone: '0703 555 0187', children: 'Chukwuemeka · JSS3 B', billed: 160_000, owing: 120_000, daysLate: 54, lastReminder: '2 Dec · WhatsApp', status: 'part' },
  { id: 'eze', family: 'Eze family', phone: '0809 555 0133', children: 'Chidera · SS2, Obinna · JSS1', billed: 345_000, owing: 80_000, daysLate: 40, lastReminder: '25 Nov · SMS', status: 'part' },
  { id: 'nnaji', family: 'Nnaji family', phone: '0814 555 0108', children: 'Chioma · SS1 Arts', billed: 170_000, owing: 170_000, daysLate: 54, lastReminder: 'Not reminded', status: 'none' },
  { id: 'okeke', family: 'Okeke family', phone: '0816 555 0139', children: 'Ebuka · JSS1 B', billed: 150_000, owing: 75_000, daysLate: 33, lastReminder: '2 Dec · WhatsApp', status: 'part' },
  { id: 'ani', family: 'Ani family', phone: '0818 555 0102', children: 'Jennifer · JSS1 B, Kosi · JSS3 A', billed: 310_000, owing: 310_000, daysLate: 54, lastReminder: '2 Dec · WhatsApp', status: 'none' },
  { id: 'mba', family: 'Mba family', phone: '0701 555 0156', children: 'Ikenna · JSS1 B', billed: 150_000, owing: 40_000, daysLate: 12, lastReminder: 'Not reminded', status: 'part' },
  { id: 'udeh', family: 'Udeh family', phone: '0706 555 0190', children: 'Favour · SS2 Commercial', billed: 185_000, owing: 185_000, daysLate: 54, lastReminder: '25 Nov · SMS', status: 'none' },
]

export const RECENT_PAYMENTS: Payment[] = [
  { id: 'p1', family: 'Nwosu family', method: 'Transfer', amount: 85_000, meta: 'Transfer · recorded by Mrs. Nwankwo · 12 min ago' },
  { id: 'p2', family: 'Okafor family', method: 'POS', amount: 100_000, meta: 'POS · 1 hour ago' },
  { id: 'p3', family: 'Chukwu family', method: 'Transfer', amount: 50_000, meta: 'Transfer · 3 hours ago' },
  { id: 'p4', family: 'Agu family', method: 'Cash', amount: 30_000, meta: 'Cash · receipt GA-2026-0412 · today' },
]

export const FEE_ITEMS: FeeItem[] = [
  { name: 'Tuition', scope: 'JSS', amount: 120_000 },
  { name: 'Tuition', scope: 'SS', amount: 145_000 },
  { name: 'Development levy', scope: 'all', amount: 15_000 },
  { name: 'Lab fee', scope: 'SS Science', amount: 10_000 },
  { name: 'Exam and report card', scope: 'all', amount: 15_000 },
]

export const naira = (n: number) => '₦' + n.toLocaleString('en-NG')

/** ₦18.2M, ₦265k — for the summary tiles. */
export function nairaCompact(n: number) {
  if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `₦${Math.round(n / 1_000)}k`
  return naira(n)
}
