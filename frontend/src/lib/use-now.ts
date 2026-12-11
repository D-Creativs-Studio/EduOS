import { useEffect, useState } from 'react'

/**
 * A clock that re-renders once a minute. Keeping the timestamp in state avoids
 * reading the system clock during render, so the UI stays stable between
 * re-renders that are not time related.
 */
export function useNow() {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(id)
  }, [])

  return now
}
