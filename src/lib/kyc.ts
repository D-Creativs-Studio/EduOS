// What a school must hand in before EduOS verifies it. Until every item is
// approved the School page shows a Verification tab, the verified badge is
// withheld, and parent-facing actions (see LOCKED_ACTIONS) stay locked.

export type KycStatus = 'missing' | 'review' | 'approved'

export interface KycRecord {
  status: KycStatus
  /** File name, or the masked number, shown back to the school. */
  note?: string
}

interface KycBase {
  id: string
  group: 'documents' | 'kyc'
  title: string
  hint: string
}

export type KycItem =
  | (KycBase & { kind: 'upload' })
  | (KycBase & {
      kind: 'number'
      digits: number
      placeholder: string
    })

export const KYC_ITEMS: KycItem[] = [
  {
    id: 'cac',
    group: 'documents',
    kind: 'upload',
    title: 'CAC certificate',
    hint: 'Certificate of incorporation or business name registration.',
  },
  {
    id: 'approval',
    group: 'documents',
    kind: 'upload',
    title: 'State approval letter',
    hint: 'Ministry of Education approval to run the school.',
  },
  {
    id: 'address',
    group: 'documents',
    kind: 'upload',
    title: 'Proof of address',
    hint: 'Utility bill or tenancy for the school premises, under 3 months old.',
  },
  {
    id: 'id',
    group: 'kyc',
    kind: 'upload',
    title: 'Proprietor’s ID',
    hint: 'NIN slip, international passport or driver’s licence.',
  },
  {
    id: 'bvn',
    group: 'kyc',
    kind: 'number',
    digits: 11,
    placeholder: '11-digit BVN',
    title: 'Proprietor’s BVN',
    hint: 'Used only to confirm identity. We never see the bank balance.',
  },
  {
    id: 'bank',
    group: 'kyc',
    kind: 'number',
    digits: 10,
    placeholder: '10-digit account number',
    title: 'School bank account',
    hint: 'Where fee payments settle. It must be in the school’s registered name.',
  },
]

/** What stays locked until the school is verified. */
export const LOCKED_ACTIONS = [
  'Publishing results to parents',
  'Sending announcements and fee reminders',
  'Buying SMS credits',
  'Using EduOS AI',
]

export function initialKyc(): Record<string, KycRecord> {
  return Object.fromEntries(KYC_ITEMS.map((item) => [item.id, { status: 'missing' }]))
}

export function kycApproved(kyc: Record<string, KycRecord>) {
  return KYC_ITEMS.filter((item) => kyc[item.id]?.status === 'approved').length
}
