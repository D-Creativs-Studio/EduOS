import { useState, useSyncExternalStore } from 'react'
import { EmptyState } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { checkConnection } from '@/lib/connection'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

/** True while the browser has no network connection. */
export function useOffline() {
  return useSyncExternalStore(
    subscribe,
    () => !navigator.onLine,
    () => false,
  )
}

/** Shown in place of the page while offline (design: "You're offline"). */
export function OfflineState() {
  const notify = useNotify()
  const [checking, setChecking] = useState(false)
  return (
    <EmptyState
      illustration="offline"
      title="You’re offline"
      body="We’ll keep what you entered and save it once you’re back online."
      action={
        <Button
          disabled={checking}
          onClick={async () => {
            // Check EduOS can really be reached, not just that Wi-Fi is on.
            setChecking(true)
            const ok = await checkConnection()
            setChecking(false)
            if (ok) window.dispatchEvent(new Event('online'))
            else notify('Still offline', 'Check your data or Wi-Fi, then try again.')
          }}
        >
          {checking ? 'Checking…' : 'Try again'}
        </Button>
      }
    />
  )
}
