import { ImageUp, Minus, Plus } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'

/** Shape of the school page banner: wide and short. */
export const COVER_ASPECT = 6
const OUTPUT_WIDTH = 1600
const MAX_ZOOM = 3

interface Focus {
  /** Point of the image (0–1 across, 0–1 down) shown at the frame's centre. */
  x: number
  y: number
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v))

/**
 * Crop a picked photo to the banner shape. Drag (or use the arrow keys) to
 * choose what shows, zoom with the slider (or + and −), then save.
 */
export function CoverCropDialog({
  src,
  onOpenChange,
  onSave,
  onPickAnother,
}: {
  /** The photo to crop; the dialog is open while this is set. */
  src: string | null
  onOpenChange: (open: boolean) => void
  onSave: (dataUrl: string) => void
  onPickAnother: () => void
}) {
  return (
    <Dialog open={src !== null} onOpenChange={onOpenChange}>
      <DialogContent className="animate-pop left-1/2 top-1/2 flex max-h-[92svh] w-[min(94vw,45rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 phone:gap-4 overflow-y-auto">
        <div>
          <DialogTitle className="font-display text-2xl text-ink">
            Position your cover
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted">
            Drag the photo to choose what shows. Use the slider to zoom.
          </DialogDescription>
        </div>
        {/* Keyed so a new photo starts centred and unzoomed. */}
        {src ? (
          <Cropper
            key={src}
            src={src}
            onSave={onSave}
            onPickAnother={onPickAnother}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function Cropper({
  src,
  onSave,
  onPickAnother,
}: {
  src: string
  onSave: (dataUrl: string) => void
  onPickAnother: () => void
}) {
  const frameRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const drag = useRef<{ x: number; y: number; focus: Focus } | null>(null)
  const zoomId = useId()
  const hintId = useId()

  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null)
  const [frameW, setFrameW] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [focus, setFocus] = useState<Focus>({ x: 0.5, y: 0.5 })
  const [dragging, setDragging] = useState(false)

  // Track the frame's width so the maths follows the dialog size.
  useEffect(() => {
    const el = frameRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setFrameW(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const frameH = frameW / COVER_ASPECT
  // Smallest scale where the photo still covers the whole frame.
  const base = natural ? Math.max(frameW / natural.w, frameH / natural.h) : 0
  const scale = base * zoom
  const shownW = natural ? natural.w * scale : 0
  const shownH = natural ? natural.h * scale : 0

  /** Keep the frame fully covered: the centre can't get too near an edge. */
  function clampFocus(f: Focus, z = zoom): Focus {
    if (!natural || !frameW) return f
    const s = base * z
    const halfX = frameW / 2 / (natural.w * s)
    const halfY = frameH / 2 / (natural.h * s)
    return { x: clamp(f.x, halfX, 1 - halfX), y: clamp(f.y, halfY, 1 - halfY) }
  }

  const f = clampFocus(focus)
  const left = frameW / 2 - f.x * shownW
  const top = frameH / 2 - f.y * shownH

  function setZoomSafe(z: number) {
    const next = clamp(z, 1, MAX_ZOOM)
    setZoom(next)
    setFocus((cur) => clampFocus(cur, next))
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!natural) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, focus: f }
    setDragging(true)
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const start = drag.current
    if (!start || !shownW) return
    setFocus(
      clampFocus({
        x: start.focus.x - (e.clientX - start.x) / shownW,
        y: start.focus.y - (e.clientY - start.y) / shownH,
      }),
    )
  }

  function endDrag() {
    drag.current = null
    setDragging(false)
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const step = e.shiftKey ? 0.08 : 0.02
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    if (moves[e.key]) {
      e.preventDefault()
      const [dx, dy] = moves[e.key]
      // Arrow moves the photo, so the visible centre goes the other way.
      setFocus(clampFocus({ x: f.x - dx, y: f.y - dy }))
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      setZoomSafe(zoom + 0.1)
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault()
      setZoomSafe(zoom - 0.1)
    }
  }

  function save() {
    const img = imgRef.current
    if (!img || !natural || !scale) return
    // The part of the original photo inside the frame.
    const sw = frameW / scale
    const sh = frameH / scale
    const sx = f.x * natural.w - sw / 2
    const sy = f.y * natural.h - sh / 2
    const canvas = document.createElement('canvas')
    canvas.width = Math.min(OUTPUT_WIDTH, Math.round(sw))
    canvas.height = Math.round(canvas.width / COVER_ASPECT)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
    onSave(canvas.toDataURL('image/jpeg', 0.85))
  }

  return (
    <>
      <div
        ref={frameRef}
        role="img"
        tabIndex={0}
        aria-label="Cover photo crop area"
        aria-describedby={hintId}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        className={`relative w-full touch-none select-none overflow-hidden rounded-xl bg-scrim/90 outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/30 ${
          natural ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
        style={{ aspectRatio: `${COVER_ASPECT} / 1` }}
      >
        <img
          ref={imgRef}
          src={src}
          alt=""
          draggable={false}
          onLoad={(e) =>
            setNatural({
              w: e.currentTarget.naturalWidth,
              h: e.currentTarget.naturalHeight,
            })
          }
          className="pointer-events-none absolute max-w-none origin-top-left"
          style={
            natural
              ? { left, top, width: shownW, height: shownH }
              : { opacity: 0 }
          }
        />
        {/* Thirds grid while dragging, to help line things up. */}
        {dragging ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,transparent_33.2%,rgba(255,255,255,0.45)_33.3%,transparent_33.5%,transparent_66.5%,rgba(255,255,255,0.45)_66.6%,transparent_66.8%),linear-gradient(to_bottom,transparent_33%,rgba(255,255,255,0.45)_33.3%,transparent_34%,transparent_66%,rgba(255,255,255,0.45)_66.6%,transparent_67%)]"
          />
        ) : null}
      </div>
      <p id={hintId} className="-mt-3 text-[0.8125rem] text-muted">
        On a keyboard, arrow keys move the photo and + / − zoom. On phones the
        sides are trimmed to fit the smaller screen.
      </p>

      <div className="flex items-center gap-3">
        <label htmlFor={zoomId} className="text-sm font-semibold text-ink">
          Zoom
        </label>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoomSafe(zoom - 0.1)}
          disabled={zoom <= 1}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-canvas disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
        >
          <Minus className="size-4" aria-hidden="true" />
        </button>
        <input
          id={zoomId}
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(e) => setZoomSafe(Number(e.target.value))}
          aria-valuetext={`${Math.round(zoom * 100)}%`}
          className="h-2 min-w-0 flex-1 cursor-pointer accent-[var(--brand-btn)]"
        />
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoomSafe(zoom + 0.1)}
          disabled={zoom >= MAX_ZOOM}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-canvas disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
        >
          <Plus className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-line-soft pt-4">
        <Button type="button" variant="ghost" onClick={onPickAnother}>
          <ImageUp className="size-4" aria-hidden="true" />
          Choose another photo
        </Button>
        <div className="flex gap-2.5">
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" onClick={save} disabled={!natural}>
            Save cover
          </Button>
        </div>
      </div>
    </>
  )
}
