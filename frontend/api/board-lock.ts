// /api/board-lock: unlock BoardOS with its password, check whether this board
// is unlocked, or lock it again.
//   GET    → { unlocked, configured }
//   POST   { password } → sets the unlock cookie, or 401
//   DELETE → clears the cookie
import { COOKIE, UNLOCK_SECONDS, cookieFrom, lockConfigured, passwordMatches, tokenValid, unlockToken } from './_board-auth.js'

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  })

const secure = (request: Request) => (new URL(request.url).protocol === 'https:' ? '; Secure' : '')

// Slow down guessing. Each server instance keeps its own count, which is
// enough to make guessing a strong password hopeless.
const tries = new Map<string, { count: number; until: number }>()
const WINDOW_MS = 15 * 60 * 1000
const MAX_TRIES = 8

const who = (request: Request) => request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function GET(request: Request) {
  return json({ unlocked: await tokenValid(cookieFrom(request)), configured: lockConfigured() })
}

export async function POST(request: Request) {
  if (!lockConfigured()) return json({ error: 'The board lock is not set up yet.' }, 503)
  const id = who(request)
  const now = Date.now()
  const seen = tries.get(id)
  if (seen && seen.until > now && seen.count >= MAX_TRIES) {
    return json({ error: 'Too many wrong tries. Wait 15 minutes, then try again.' }, 429)
  }
  let password = ''
  try {
    const body = (await request.json()) as { password?: unknown }
    if (typeof body.password === 'string') password = body.password.slice(0, 200)
  } catch {
    return json({ error: 'Send the password.' }, 400)
  }
  if (!password || !(await passwordMatches(password))) {
    const next = seen && seen.until > now ? { count: seen.count + 1, until: seen.until } : { count: 1, until: now + WINDOW_MS }
    tries.set(id, next)
    await pause(600)
    return json({ error: 'That password is not right.' }, 401)
  }
  tries.delete(id)
  const token = await unlockToken()
  return json({ unlocked: true }, 200, {
    'Set-Cookie': `${COOKIE}=${token}; Path=/; Max-Age=${UNLOCK_SECONDS}; HttpOnly; SameSite=Strict${secure(request)}`,
  })
}

export async function DELETE(request: Request) {
  return json({ unlocked: false }, 200, { 'Set-Cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${secure(request)}` })
}
