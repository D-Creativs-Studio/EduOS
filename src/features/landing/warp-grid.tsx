import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from './use-in-view'

const CELL = 64 // grid spacing, px
const STEP = 10 // points along each line, px
const RADIUS = 150 // reach of the warp, px
const PUSH = 34 // how far lines bulge at the cursor, px

/**
 * The hero's background grid. A silver shimmer drifts across the lines on
 * its own; when the mouse comes in, the shimmer glides to it and the lines
 * bend outward like a lens. When the mouse leaves they ease back flat and
 * the shimmer drifts off again. Still on reduced motion; touch screens get
 * the drifting shimmer without the warp.
 */
export function WarpGrid({ className }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return
    const still = prefersReducedMotion()
    const canHover = window.matchMedia('(hover: hover)').matches

    let w = 0
    let h = 0
    let raf = 0
    let onScreen = true
    const t0 = performance.now()
    // Where the warp is, and how strong (eases towards the target).
    const target = { x: 0, y: 0, on: 0 }
    const cur = { x: 0, y: 0, on: 0 }

    function warp(px: number, py: number): [number, number] {
      if (cur.on < 0.001) return [px, py]
      const dx = px - cur.x
      const dy = py - cur.y
      const d2 = dx * dx + dy * dy
      // Push grows with distance, then fades: a smooth lens with no fold at
      // the centre. Peaks at PUSH px one RADIUS away (d·e^(-d²/2R²) tops out
      // at R·e^-½).
      const k = (PUSH / (RADIUS * Math.exp(-0.5))) * cur.on * Math.exp(-d2 / (2 * RADIUS * RADIUS))
      return [px + dx * k, py + dy * k]
    }

    /** Where the shimmer is when nobody is pointing: a slow looping drift. */
    function drift(t: number): [number, number] {
      const s = (t - t0) / 1000
      return [w * (0.5 + 0.36 * Math.sin(s * 0.23)), h * (0.34 + 0.22 * Math.sin(s * 0.31 + 1.2))]
    }

    function strokeGrid() {
      ctx!.beginPath()
      for (let x = 0.5; x <= w; x += CELL) {
        for (let y = 0; y <= h + STEP; y += STEP) {
          const [a, b] = warp(x, y)
          if (y === 0) ctx!.moveTo(a, b)
          else ctx!.lineTo(a, b)
        }
      }
      for (let y = 0.5; y <= h; y += CELL) {
        for (let x = 0; x <= w + STEP; x += STEP) {
          const [a, b] = warp(x, y)
          if (x === 0) ctx!.moveTo(a, b)
          else ctx!.lineTo(a, b)
        }
      }
    }

    function draw(t: number) {
      ctx!.clearRect(0, 0, w, h)
      ctx!.lineWidth = 1
      strokeGrid()
      ctx!.strokeStyle = 'rgba(255, 255, 255, 0.06)'
      ctx!.stroke()
      if (still) return
      // Silver sheen: follows the mouse when it's here, drifts when it isn't.
      const [dx, dy] = drift(t)
      const sx = dx + (cur.x - dx) * cur.on
      const sy = dy + (cur.y - dy) * cur.on
      const pulse = 1 + 0.08 * Math.sin((t - t0) / 650)
      const r = (RADIUS * 1.9 + 30 * cur.on) * pulse
      const sheen = (a: number) => {
        const g = ctx!.createRadialGradient(sx, sy, 0, sx, sy, r)
        g.addColorStop(0, `rgba(248, 251, 255, ${a})`)
        g.addColorStop(0.45, `rgba(214, 226, 238, ${a * 0.45})`)
        g.addColorStop(1, 'rgba(214, 226, 238, 0)')
        return g
      }
      // A soft halo first, then the bright line on top.
      ctx!.lineWidth = 4
      ctx!.strokeStyle = sheen(0.16 + 0.06 * cur.on)
      ctx!.stroke()
      ctx!.lineWidth = 1.25
      ctx!.strokeStyle = sheen(0.85 + 0.15 * cur.on)
      ctx!.stroke()
    }

    function tick(t: number) {
      raf = 0
      cur.x += (target.x - cur.x) * 0.16
      cur.y += (target.y - cur.y) * 0.16
      cur.on += (target.on - cur.on) * 0.08
      draw(t)
      // The shimmer keeps moving, so keep drawing while the hero is in view.
      if (onScreen && !still) raf = requestAnimationFrame(tick)
    }
    const kick = () => {
      if (!raf && !still) raf = requestAnimationFrame(tick)
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const r = el!.getBoundingClientRect()
      w = r.width
      h = r.height
      el!.width = Math.round(w * dpr)
      el!.height = Math.round(h * dpr)
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
      draw(performance.now())
    }

    function onMove(e: PointerEvent) {
      const r = el!.getBoundingClientRect()
      const x = e.clientX - r.left
      const y = e.clientY - r.top
      const inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height
      if (inside && target.on === 0 && cur.on < 0.01) {
        // Glide in from where the shimmer is, not from where the mouse last left.
        const [dx, dy] = drift(performance.now())
        cur.x = dx
        cur.y = dy
      }
      target.x = x
      target.y = y
      target.on = inside ? 1 : 0
    }
    function onLeave() {
      target.on = 0
    }

    const ro = new ResizeObserver(resize)
    ro.observe(el)
    resize()
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      if (onScreen) kick()
    })
    io.observe(el)
    if (!still && canHover) {
      window.addEventListener('pointermove', onMove, { passive: true })
      document.documentElement.addEventListener('pointerleave', onLeave)
    }
    return () => {
      ro.disconnect()
      io.disconnect()
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return <canvas ref={canvas} aria-hidden="true" className={className} />
}
