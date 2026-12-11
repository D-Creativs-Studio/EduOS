import { useSyncExternalStore } from 'react'

/** Whether the AI side panel is open. Shared so the layout can make room for it. */
let open = false
const listeners = new Set<() => void>()

export function setAssistantOpen(next: boolean) {
  if (open === next) return
  open = next
  listeners.forEach((l) => l())
}

export function useAssistantOpen() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => open,
  )
}

/** Panel width on desktop. In rem so it scales with the rest of the UI. */
export const PANEL_WIDTH = '22.5rem'
