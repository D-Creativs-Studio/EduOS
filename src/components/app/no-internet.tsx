import { RotateCw, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Logo } from '@/components/brand/logo'
import { checkConnection } from '@/lib/connection'

/**
 * Full-screen "No internet" page with a real retry: it checks EduOS can be
 * reached before calling `onBack`, and tries again by itself when the
 * device reports it's back online and every 15 seconds.
 */
export function NoInternetPage({ onBack = () => window.location.reload() }: { onBack?: () => void }) {
  const [checking, setChecking] = useState(false)
  const [note, setNote] = useState('')

  async function retry(auto = false) {
    if (checking) return
    setChecking(true)
    const ok = await checkConnection()
    setChecking(false)
    if (ok) onBack()
    else if (!auto) setNote('Still no connection. Check your data or Wi-Fi, then try again.')
  }

  useEffect(() => {
    const onOnline = () => void retry(true)
    window.addEventListener('online', onOnline)
    const timer = window.setInterval(() => void retry(true), 15_000)
    return () => {
      window.removeEventListener('online', onOnline)
      window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-canvas px-6 py-10 text-center">
      <Logo />
      <span className="grid size-16 place-items-center rounded-2xl bg-head text-ink-soft">
        <WifiOff className="size-8" aria-hidden="true" />
      </span>
      <div className="max-w-md">
        <h1 className="font-display text-[2rem] leading-tight text-ink">No internet connection</h1>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-soft">
          EduOS needs the internet to load this page. Anything you’ve already entered is kept on this device.
        </p>
      </div>
      <button
        type="button"
        onClick={() => void retry()}
        disabled={checking}
        className="inline-flex h-11 items-center gap-2 rounded-[0.625rem] bg-brand-btn px-5 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-70 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/25"
      >
        <RotateCw className={checking ? 'size-4 animate-spin motion-reduce:animate-none' : 'size-4'} aria-hidden="true" />
        {checking ? 'Checking…' : 'Try again'}
      </button>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-ink-soft">
        {note || 'We’ll reconnect by ourselves as soon as you’re back online.'}
      </p>
    </main>
  )
}
