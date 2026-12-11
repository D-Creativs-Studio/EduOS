/** Loads the sign-in and setup screens (one shared file). Safe to call often. */
export const loadAuthPages = () => import('./auth-pages')

/** Fetch them in the background once the browser has nothing else to do. */
export function preloadAuthPages() {
  const run = () => void loadAuthPages()
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout: 3000 })
    return () => window.cancelIdleCallback(id)
  }
  const t = window.setTimeout(run, 1500)
  return () => window.clearTimeout(t)
}
