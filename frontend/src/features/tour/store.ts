import { useSyncExternalStore } from 'react'

/**
 * The product tour that follows onboarding. "welcome" shows the offer card,
 * "running" walks through the steps, "done" means it was finished or skipped.
 * Nothing stored yet means this person has never been offered the tour.
 */
export type TourStatus = 'welcome' | 'running' | 'done'

export interface TourState {
  status: TourStatus
  step: number
}

const KEY = 'eduos.tour.v1'
const listeners = new Set<() => void>()
let cache: TourState | null | undefined

function read(): TourState | null {
  if (cache !== undefined) return cache
  try {
    const raw = localStorage.getItem(KEY)
    const parsed = raw ? (JSON.parse(raw) as TourState) : null
    cache =
      parsed && ['welcome', 'running', 'done'].includes(parsed.status)
        ? { status: parsed.status, step: Number(parsed.step) || 0 }
        : null
  } catch {
    cache = null
  }
  return cache
}

function write(next: TourState) {
  cache = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Private mode: the tour still works for this visit.
  }
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useTour() {
  return useSyncExternalStore(subscribe, read, () => null)
}

/** Offer the tour the next time the dashboard opens. */
export function offerTour() {
  write({ status: 'welcome', step: 0 })
}

export function startTour() {
  write({ status: 'running', step: 0 })
}

export function goToStep(step: number) {
  write({ status: 'running', step })
}

export function endTour() {
  write({ status: 'done', step: 0 })
}
