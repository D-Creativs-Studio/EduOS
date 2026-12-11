import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * The rendered size of an element, kept up to date. Uses a callback ref, so
 * the size keeps following the element even if it is swapped for a new one
 * (a layout change, or a code update while the board is open). Watching
 * only the first element left the 3D view blank, measuring a detached one.
 */
export function useSize<T extends HTMLElement>() {
  const [size, setSize] = useState({ w: 0, h: 0 })
  const observer = useRef<ResizeObserver | null>(null)

  const ref = useCallback((el: T | null) => {
    observer.current?.disconnect()
    observer.current = null
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width)
      const h = Math.round(entry.contentRect.height)
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }))
    })
    ro.observe(el)
    observer.current = ro
  }, [])

  useEffect(() => () => observer.current?.disconnect(), [])

  return [ref, size] as const
}
