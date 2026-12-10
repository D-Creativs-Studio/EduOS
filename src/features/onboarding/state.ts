import { createContext, useContext } from 'react'
import { isSchoolId, makeSchoolId } from '@/lib/school-id'
import { initialKyc } from '@/lib/kyc'
import type { KycRecord } from '@/lib/kyc'
import { STARTER_WORKFLOWS } from '@/lib/workflows'

export interface AccountSetup {
  schoolName: string
  fullName: string
  email: string
  phone: string
}

export interface BrandProfile {
  logo: string | null
  /** Banner image for the school page; the brand colour shows when unset. */
  cover: string | null
  color: string
  type: string
  city: string
  state: string
  motto: string
}

export interface TermSetup {
  session: string
  term: string
  startDate: string
  endDate: string
}

export interface OnboardingState {
  /** Made once at sign-up and never changed, e.g. EDU-7K3Q9P. */
  schoolId: string
  account: AccountSetup
  /** Sign-in email confirmed (onboarding). Not the same as school KYC. */
  verified: boolean
  /** School documents and proprietor KYC, by KYC_ITEMS id. */
  kyc: Record<string, KycRecord>
  profile: BrandProfile
  term: TermSetup
  workflows: Record<string, boolean>
  workflowsReviewed: boolean
  completedAt: string | null
}

export const STORAGE_KEY = 'eduos.demo.v1'

export function createInitialState(): OnboardingState {
  return {
    schoolId: makeSchoolId(),
    account: { schoolName: '', fullName: '', email: '', phone: '' },
    verified: false,
    kyc: initialKyc(),
    profile: {
      logo: null,
      cover: null,
      color: '#0c5b3c',
      type: '',
      city: '',
      state: '',
      motto: '',
    },
    term: {
      session: '2026/2027',
      term: 'First',
      startDate: '',
      endDate: '',
    },
    workflows: Object.fromEntries(
      STARTER_WORKFLOWS.map((workflow) => [workflow.id, false]),
    ),
    workflowsReviewed: false,
    completedAt: null,
  }
}

export function loadState(): OnboardingState {
  const initial = createInitialState()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as Partial<OnboardingState>) : {}
    const state: OnboardingState = {
      ...initial,
      ...parsed,
      schoolId: isSchoolId(parsed.schoolId) ? parsed.schoolId : initial.schoolId,
      account: { ...initial.account, ...parsed.account },
      profile: { ...initial.profile, ...parsed.profile },
      term: { ...initial.term, ...parsed.term },
      workflows: { ...initial.workflows, ...parsed.workflows },
      kyc: { ...initial.kyc, ...parsed.kyc },
    }
    // A new or older save gets its School ID now, and keeps it from here on:
    // other parts (staff IDs) read it before the app saves anything.
    if (parsed.schoolId !== state.schoolId) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    }
    return state
  } catch {
    return initial
  }
}

export interface OnboardingContextValue {
  state: OnboardingState
  activeWorkflows: number
  termComplete: boolean
  /** Every KYC item approved: the school is verified. */
  kycComplete: boolean
  patchAccount: (patch: Partial<AccountSetup>) => void
  patchProfile: (patch: Partial<BrandProfile>) => void
  patchTerm: (patch: Partial<TermSetup>) => void
  setVerified: (verified: boolean) => void
  /** Hand in one KYC item; it goes to review. */
  submitKyc: (id: string, note: string) => void
  setWorkflow: (id: string, on: boolean) => void
  markWorkflowsReviewed: () => void
  complete: () => void
  reset: () => void
}

export const OnboardingContext = createContext<OnboardingContextValue | null>(
  null,
)

export function useOnboarding() {
  const context = useContext(OnboardingContext)
  if (!context) {
    throw new Error('useOnboarding must be used inside OnboardingProvider')
  }
  return context
}
