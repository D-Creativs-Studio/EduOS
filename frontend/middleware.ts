// Vercel routing middleware: the board's code (the board-page bundle) is only
// sent to a board that has been unlocked with the BoardOS password. The lock
// screen itself is in the main bundle, so it still loads.
import { cookieFrom, tokenValid } from './api/_board-auth.js'

export const config = {
  matcher: ['/assets/board-page-:rest*'],
}

export default async function middleware(request: Request) {
  if (await tokenValid(cookieFrom(request))) return undefined
  return new Response('BoardOS is locked.', {
    status: 401,
    headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
  })
}
