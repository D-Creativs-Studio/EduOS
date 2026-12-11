import { useEffect, useSyncExternalStore } from 'react'

/**
 * Light, dark, or whatever the device uses. Saved on this device. The
 * script in index.html applies it before the app loads so the page never
 * flashes the wrong colours.
 */
export type ThemePref = 'light' | 'dark' | 'system'

const KEY = 'eduos.theme'
const listeners = new Set<() => void>()
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system'
  }
}

let pref = readPref()

function resolve(p: ThemePref) {
  return p === 'system' ? (media().matches ? 'dark' : 'light') : p
}

function apply() {
  const dark = resolve(pref) === 'dark'
  const root = document.documentElement
  root.classList.toggle('dark', dark)
  root.style.colorScheme = dark ? 'dark' : 'light'
  listeners.forEach((fn) => fn())
}

export function setThemePref(next: ThemePref) {
  pref = next
  try {
    if (next === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, next)
  } catch {
    // Not saved: still applies for this visit.
  }
  apply()
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

const snapshot = () => `${pref}|${resolve(pref)}`

export function useTheme() {
  const [p, resolved] = useSyncExternalStore(subscribe, snapshot).split('|') as [
    ThemePref,
    'light' | 'dark',
  ]

  // Follow the device while on "Match device".
  useEffect(() => {
    const m = media()
    const onChange = () => {
      if (pref === 'system') apply()
    }
    m.addEventListener('change', onChange)
    return () => m.removeEventListener('change', onChange)
  }, [])

  return { pref: p, dark: resolved === 'dark', setPref: setThemePref }
}
