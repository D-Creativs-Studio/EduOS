import { useSyncExternalStore } from 'react'
import { EmptyState } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'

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
  return (
    <EmptyState
      illustration="offline"
      title="You’re offline"
      body="We’ll keep what you entered and save it once you’re back online."
      action={
        <Button
          onClick={() => {
            // Back online: re-check so the page comes back as it was.
            if (navigator.onLine) window.dispatchEvent(new Event('online'))
            else notify('Still offline', 'Check your data or Wi-Fi, then try again.')
          }}
        >
          Try again
        </Button>
      }
    />
  )
}
