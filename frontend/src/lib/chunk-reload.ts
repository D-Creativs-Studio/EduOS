const RELOAD_KEY = 'eduos.chunk-reload'

/** A screen's code couldn't be downloaded: a new deploy, or a network blip. */
export function isChunkError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk/i.test(
    message,
  )
}

/**
 * Reloads the page to fetch the latest code, at most once a minute, so a
 * file that's really missing can't cause a reload loop. Returns false when
 * it already tried.
 */
export function reloadForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0)
    if (Date.now() - last < 60_000) return false
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  } catch {
    // Storage unavailable: reload anyway, once.
  }
  window.location.reload()
  return true
}
