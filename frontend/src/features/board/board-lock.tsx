// The BoardOS lock screen. The board only loads once the server has checked
// the password (/api/board-lock) and set its unlock cookie; the board's code
// itself is held back by the middleware until then. Kept small: it's in the
// main bundle so it shows before any board code arrives.
import { LoaderCircle, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { EduosMark } from '@/components/brand/eduos-mark'
import { cn } from '@/lib/utils'
import { themeClass, useBoardTheme } from './board-theme'

type Status = 'checking' | 'locked' | 'unlocked' | 'not-set-up' | 'offline'

export function BoardLock({ children }: { children: ReactNode }) {
  const look = useBoardTheme()
  const [status, setStatus] = useState<Status>('checking')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    fetch('/api/board-lock', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('unreachable'))))
      .then((d: { unlocked?: boolean; configured?: boolean }) => {
        if (live) setStatus(d.unlocked ? 'unlocked' : d.configured ? 'locked' : 'not-set-up')
      })
      .catch(() => live && setStatus('offline'))
    return () => {
      live = false
    }
  }, [attempt])

  if (status === 'unlocked') return <>{children}</>

  async function unlock(e: FormEvent) {
    e.preventDefault()
    if (!password || busy) return
    setBusy(true)
    setError('')
    try {
      const r = await fetch('/api/board-lock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const d = (await r.json().catch(() => ({}))) as { error?: string }
      if (r.ok) {
        setPassword('')
        setStatus('unlocked')
      } else setError(d.error ?? 'That did not work. Try again.')
    } catch {
      setError('Can’t reach EduOS. Check the internet connection.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cn('fixed inset-0 grid place-items-center overflow-y-auto bg-b-app p-6 text-b-ink', themeClass(look))}>
      <section className="w-full max-w-md rounded-xl bg-b-side p-8 shadow-2xl">
        <div className="flex items-center gap-3">
          <EduosMark className="size-10" />
          <p className="font-display text-3xl">
            Board<span className="text-b-hi">OS</span>
          </p>
        </div>
        {status === 'checking' ? (
          <p className="mt-8 flex items-center gap-2 text-b-ink/70">
            <LoaderCircle className="size-5 animate-spin" /> Checking this board…
          </p>
        ) : status === 'not-set-up' ? (
          <div className="mt-8 space-y-3 text-b-ink/80">
            <h1 className="font-display text-2xl text-b-ink">The board lock isn’t set up</h1>
            <p>
              BoardOS stays locked until it has a password. Whoever runs EduOS for the school sets <b>BOARD_PASSWORD_HASH</b> and <b>BOARD_SESSION_SECRET</b> on the
              server.
            </p>
          </div>
        ) : status === 'offline' ? (
          <div className="mt-8 space-y-4 text-b-ink/80">
            <h1 className="font-display text-2xl text-b-ink">Can’t reach EduOS</h1>
            <p>The board needs the internet to unlock. Check the connection, then try again.</p>
            <button
              type="button"
              onClick={() => {
                setStatus('checking')
                setAttempt((n) => n + 1)
              }}
              className="h-12 rounded-md bg-b-hi px-5 font-bold text-b-on-hi hover:bg-b-hi-hover"
            >
              Try again
            </button>
          </div>
        ) : (
          <form onSubmit={unlock} className="mt-8 flex flex-col gap-4">
            <h1 className="flex items-center gap-2 font-display text-2xl">
              <Lock className="size-5 text-b-hi" /> This board is locked
            </h1>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-b-ink/70">
              Board password
              <input
                type="password"
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'board-lock-error' : undefined}
                className="h-12 rounded-md border border-b-ink/15 bg-b-field px-3 text-lg text-b-ink focus:border-b-hi focus:outline-none"
              />
            </label>
            {error ? (
              <p id="board-lock-error" role="alert" className="text-sm font-medium text-b-bad">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={!password || busy}
              className="flex h-12 items-center justify-center gap-2 rounded-md bg-b-hi font-bold text-b-on-hi hover:bg-b-hi-hover disabled:opacity-50"
            >
              {busy ? <LoaderCircle className="size-5 animate-spin" /> : null} Unlock the board
            </button>
            <p className="text-sm text-b-ink/55">It stays unlocked on this board for 12 hours, or until someone locks it.</p>
          </form>
        )}
      </section>
    </div>
  )
}
