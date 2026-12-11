// Handwriting on the board: smooth paths, pictures of the ink for the AI to
// read, and the little event hub that brings a tablet's strokes to the board.
import type { Pt } from './shapes'

/** A smooth path through the points (curves through the midpoints). */
export function inkPath(pts: Pt[]) {
  if (pts.length === 0) return ''
  if (pts.length < 3) return `M${pts[0].x} ${pts[0].y}` + pts.map((p) => `L${p.x} ${p.y}`).join('')
  let d = `M${pts[0].x} ${pts[0].y}`
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2
    const my = (pts[i].y + pts[i + 1].y) / 2
    d += `Q${pts[i].x} ${pts[i].y} ${mx.toFixed(1)} ${my.toFixed(1)}`
  }
  const last = pts[pts.length - 1]
  return d + `L${last.x} ${last.y}`
}

export interface Box {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export function boxOf(strokes: Pt[][]): Box | null {
  const all = strokes.flat()
  if (!all.length) return null
  return {
    minX: Math.min(...all.map((p) => p.x)),
    minY: Math.min(...all.map((p) => p.y)),
    maxX: Math.max(...all.map((p) => p.x)),
    maxY: Math.max(...all.map((p) => p.y)),
  }
}

/** Dark ink on white, cropped to the writing: easiest for the AI to read. */
export function inkPicture(strokes: Pt[][]): string | null {
  const box = boxOf(strokes)
  if (!box) return null
  const pad = 24
  const w = box.maxX - box.minX + pad * 2
  const h = box.maxY - box.minY + pad * 2
  const k = Math.min(2, 900 / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * k)
  canvas.height = Math.round(h * k)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(k, k)
  ctx.translate(pad - box.minX, pad - box.minY)
  ctx.strokeStyle = '#111111'
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const s of strokes) ctx.stroke(new Path2D(inkPath(s)))
  return canvas.toDataURL('image/png').split(',')[1] ?? null
}

/** Ask the AI what formula the handwriting says. */
export async function readHandwriting(png: string): Promise<{ formula: string | null; read: string } | { error: string }> {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'ink', files: [{ name: 'board.png', mimeType: 'image/png', data: png }] }),
    })
    const data = (await res.json().catch(() => ({}))) as { formula?: unknown; read?: unknown; error?: unknown }
    if (res.ok) {
      return {
        formula: typeof data.formula === 'string' && data.formula ? data.formula : null,
        read: typeof data.read === 'string' ? data.read : '',
      }
    }
    if (data.error === 'not-configured') return { error: 'Handwriting reading needs the AI, which isn’t connected here.' }
    if (data.error === 'rate-limited') return { error: 'Too many at once. Wait a moment and write again.' }
    return { error: 'Couldn’t read that just now.' }
  } catch {
    return { error: 'No internet: handwriting reading needs it.' }
  }
}

/* ---------- Strokes arriving from the teacher's tablet ---------- */

/** Points are 0–1 across a 16:9 writing pad. */
export type InboxEvent =
  | { type: 'ink'; id: string; pts: [number, number][]; colour: string; width: number; done: boolean }
  | { type: 'clear' }

export interface Inbox {
  emit: (e: InboxEvent) => void
  subscribe: (fn: (e: InboxEvent) => void) => () => void
}

export function createInbox(): Inbox {
  const listeners = new Set<(e: InboxEvent) => void>()
  return {
    emit: (e) => listeners.forEach((fn) => fn(e)),
    subscribe: (fn) => {
      listeners.add(fn)
      return () => {
        listeners.delete(fn)
      }
    },
  }
}

export const PAD_RATIO = 16 / 9
export const INK_COLOURS = ['#f8fafc', '#facc15', '#38bdf8', '#f472b6', '#4ade80']
export const INK_WIDTHS = [4, 8, 14]

/** How a pen colour shows: chalk on the dark board, ink on the light one. */
export function penShown(colour: string) {
  const i = INK_COLOURS.indexOf(colour)
  return i < 0 ? colour : `var(--pen-${i})`
}

/** A colour the way a canvas needs it, with CSS variables looked up on an element. */
export function solidColour(colour: string, el: Element) {
  const m = /^var\((--[\w-]+)\)$/.exec(colour)
  return m ? getComputedStyle(el).getPropertyValue(m[1]).trim() || '#000' : colour
}

/** What the AI made of a sketched mechanical part. */
export interface PartReading {
  name: string
  operation: 'extrude' | 'revolve'
  width: number | null
  depth: number | null
  about: string
}

/** Ask the AI what a sketched part is, whether to extrude or revolve it, and a real size. */
export async function readPartSketch(png: string): Promise<PartReading | { error: string }> {
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'part', files: [{ name: 'sketch.png', mimeType: 'image/png', data: png }] }),
    })
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (res.ok) {
      return {
        name: typeof data.name === 'string' ? data.name : '',
        operation: data.operation === 'revolve' ? 'revolve' : 'extrude',
        width: typeof data.width === 'number' ? data.width : null,
        depth: typeof data.depth === 'number' ? data.depth : null,
        about: typeof data.about === 'string' ? data.about : '',
      }
    }
    if (data.error === 'not-configured') return { error: 'The AI isn’t connected here, so BoardOS read the sketch on its own.' }
    if (data.error === 'rate-limited') return { error: 'The AI is busy. BoardOS read the sketch on its own.' }
    return { error: 'The AI couldn’t look just now. BoardOS read the sketch on its own.' }
  } catch {
    return { error: 'No internet for the AI. BoardOS read the sketch on its own.' }
  }
}
