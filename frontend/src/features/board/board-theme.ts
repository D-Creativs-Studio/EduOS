// BoardOS light or dark. Light (the EduOS palette) unless the teacher picks
// dark; the choice is saved on this board. The colours themselves are CSS
// variables in index.css: .boardos-dark on the board's root swaps them.
import { useSyncExternalStore } from 'react'

export type BoardTheme = 'light' | 'dark'

const KEY = 'boardos.theme'
const listeners = new Set<() => void>()

function read(): BoardTheme {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

let theme = read()

export function setBoardTheme(next: BoardTheme) {
  theme = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Not saved: still applies until the page reloads.
  }
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export function useBoardTheme() {
  return useSyncExternalStore(subscribe, () => theme)
}

/** The class for the board's root element. */
export const themeClass = (t: BoardTheme) => (t === 'dark' ? 'boardos-dark' : '')

/** Locks the board again on this device, then shows the lock screen. */
export async function lockBoard() {
  try {
    await fetch('/api/board-lock', { method: 'DELETE' })
  } finally {
    window.location.reload()
  }
}
