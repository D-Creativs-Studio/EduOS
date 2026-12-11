// The BoardOS lock, shared by /api/board-lock and the middleware that guards
// the board's code. Server only.
//
// BOARD_PASSWORD_HASH holds the SHA-256 (hex) of the board password, so the
// password itself is never stored. BOARD_SESSION_SECRET signs the cookie a
// board gets once unlocked. Both are environment variables (Vercel settings,
// and .env.local when developing). With either missing, the board stays locked.

export const COOKIE = 'boardos_unlock'
/** How long a board stays unlocked: a school day. */
export const UNLOCK_SECONDS = 12 * 60 * 60

const enc = new TextEncoder()

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

export async function sha256Hex(text: string) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text)))
}

/** Compares two strings in time that doesn't depend on where they differ. */
export function sameText(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

function settings() {
  const hash = (process.env.BOARD_PASSWORD_HASH ?? '').trim().toLowerCase()
  const secret = (process.env.BOARD_SESSION_SECRET ?? '').trim()
  return /^[0-9a-f]{64}$/.test(hash) && secret.length >= 32 ? { hash, secret } : null
}

export const lockConfigured = () => settings() !== null

async function sign(value: string, secret: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(value)))
}

export async function passwordMatches(password: string) {
  const s = settings()
  if (!s) return false
  return sameText(await sha256Hex(password), s.hash)
}

/** A cookie value that proves the board was unlocked, until it expires. */
export async function unlockToken(now = Date.now()) {
  const s = settings()
  if (!s) return null
  const expires = String(Math.floor(now / 1000) + UNLOCK_SECONDS)
  return `${expires}.${await sign(expires, s.secret)}`
}

export async function tokenValid(token: string | null | undefined, now = Date.now()) {
  const s = settings()
  if (!s || !token) return false
  const [expires, mac] = token.split('.')
  if (!expires || !mac || !/^\d+$/.test(expires) || Number(expires) * 1000 < now) return false
  return sameText(await sign(expires, s.secret), mac)
}

export function cookieFrom(request: Request) {
  const raw = request.headers.get('cookie') ?? ''
  for (const part of raw.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === COOKIE) return rest.join('=')
  }
  return null
}
