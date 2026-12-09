import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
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
    patchAccount,
    patchProfile,
    patchTerm,
    setVerified,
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
