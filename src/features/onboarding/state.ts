import { createContext, useContext } from 'react'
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
  account: AccountSetup
  verified: boolean
  profile: BrandProfile
  term: TermSetup
  workflows: Record<string, boolean>
  workflowsReviewed: boolean
  completedAt: string | null
}

export const STORAGE_KEY = 'eduos.demo.v1'

export function createInitialState(): OnboardingState {
  return {
    account: { schoolName: '', fullName: '', email: '', phone: '' },
    verified: false,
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
    if (!raw) return initial
    const parsed = JSON.parse(raw) as Partial<OnboardingState>
    return {
      ...initial,
      ...parsed,
      account: { ...initial.account, ...parsed.account },
      profile: { ...initial.profile, ...parsed.profile },
      term: { ...initial.term, ...parsed.term },
      workflows: { ...initial.workflows, ...parsed.workflows },
    }
  } catch {
    return initial
  }
}

export interface OnboardingContextValue {
  state: OnboardingState
  activeWorkflows: number
  termComplete: boolean
  patchAccount: (patch: Partial<AccountSetup>) => void
  patchProfile: (patch: Partial<BrandProfile>) => void
  patchTerm: (patch: Partial<TermSetup>) => void
  setVerified: (verified: boolean) => void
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
