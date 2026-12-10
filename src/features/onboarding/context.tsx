import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { KYC_ITEMS, kycApproved } from '@/lib/kyc'
import { STARTER_WORKFLOWS } from '@/lib/workflows'
import {
  OnboardingContext,
  STORAGE_KEY,
  createInitialState,
  loadState,
} from './state'
import type {
  AccountSetup,
  BrandProfile,
  OnboardingContextValue,
  OnboardingState,
  TermSetup,
} from './state'

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OnboardingState>(loadState)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // Storage can be unavailable in private browsing; the demo still works.
    }
  }, [state])

  const patchAccount = useCallback((patch: Partial<AccountSetup>) => {
    setState((current) => ({
      ...current,
      account: { ...current.account, ...patch },
    }))
  }, [])

  const patchProfile = useCallback((patch: Partial<BrandProfile>) => {
    setState((current) => ({
      ...current,
      profile: { ...current.profile, ...patch },
    }))
  }, [])

  const patchTerm = useCallback((patch: Partial<TermSetup>) => {
    setState((current) => ({
      ...current,
      term: { ...current.term, ...patch },
    }))
  }, [])

  const setVerified = useCallback((verified: boolean) => {
    setState((current) => ({ ...current, verified }))
  }, [])

  const submitKyc = useCallback((id: string, note: string) => {
    setState((current) => ({
      ...current,
      kyc: { ...current.kyc, [id]: { status: 'review', note } },
    }))
  }, [])

  // Preview build: there's no review team behind this, so anything in review
  // is approved a few seconds later (also after a reload).
  const inReview = KYC_ITEMS.filter((item) => state.kyc[item.id]?.status === 'review')
    .map((item) => item.id)
    .join(',')
  useEffect(() => {
    if (!inReview) return
    const timer = window.setTimeout(() => {
      setState((current) => ({
        ...current,
        kyc: Object.fromEntries(
          Object.entries(current.kyc).map(([id, record]) => [
            id,
            inReview.split(',').includes(id) && record.status === 'review'
              ? { ...record, status: 'approved' as const }
              : record,
          ]),
        ),
      }))
    }, 4000)
    return () => window.clearTimeout(timer)
  }, [inReview])

  const setWorkflow = useCallback((id: string, on: boolean) => {
    setState((current) => ({
      ...current,
      workflows: { ...current.workflows, [id]: on },
    }))
  }, [])

  const markWorkflowsReviewed = useCallback(() => {
    setState((current) => ({ ...current, workflowsReviewed: true }))
  }, [])

  const complete = useCallback(() => {
    setState((current) => ({
      ...current,
      completedAt: current.completedAt ?? new Date().toISOString(),
    }))
  }, [])

  const reset = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore storage failures.
    }
    setState(createInitialState())
  }, [])

  const activeWorkflows = STARTER_WORKFLOWS.reduce(
    (count, workflow) => count + (state.workflows[workflow.id] ? 1 : 0),
    0,
  )

  const value: OnboardingContextValue = {
    state,
    activeWorkflows,
    termComplete: Boolean(state.term.startDate && state.term.endDate),
    kycComplete: kycApproved(state.kyc) === KYC_ITEMS.length,
    patchAccount,
    patchProfile,
    patchTerm,
    setVerified,
    submitKyc,
    setWorkflow,
    markWorkflowsReviewed,
    complete,
    reset,
  }

  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  )
}
