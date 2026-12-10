// Is there really an internet connection? `navigator.onLine` only says the
// device is on a network (Wi-Fi with no internet still counts as online), so
// a retry asks EduOS itself for a tiny file instead.

const PING_URL = '/favicon.svg'

/** True when EduOS answers within a few seconds. */
export async function checkConnection(timeoutMs = 5_000) {
  if (!navigator.onLine) return false
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(`${PING_URL}?ping=${Date.now()}`, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
    })
    return res.ok
  } catch {
    return false
  } finally {
    window.clearTimeout(timer)
  }
}
