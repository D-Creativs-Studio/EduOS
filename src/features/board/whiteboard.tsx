// The BoardOS drawing board.
// - Shape magic: a rough triangle, square, circle or line becomes a clean one.
// - Maths pen: write an equation by hand; the AI reads it and plots it here.
// - Sketch a cube, cuboid, cylinder or cone: BoardOS offers it as a 3D model.
// - Sketch the outline of a mechanical part: "Make a 3D part" neatens it like
//   a CAD sketch and extrudes or revolves it in the engineering workshop.
// - Draw circles touching each other (one inside another for a shared shaft,
//   a line from one to another for a belt): "Make gears" turns them into a
//   machine that runs, with each wheel's speed worked out.
// - Strokes from the teacher's tablet appear live.
// - Several pages, saved as pictures when needed.
import {
  Box as BoxIcon,
  ChevronLeft,
  ChevronRight,
  Cog,
  Download,
  Eraser,
  FilePlus2,
  LineChart,
  Loader2,
  Pencil,
  Sigma,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { cn } from '@/lib/utils'
import { GearView } from './gear-view'
import { beltsFrom, isRound } from './gears'
import type { DrawnCircle, DrawnLine } from './gears'
import { GraphCanvas } from './graph'
import { INK_COLOURS, INK_WIDTHS, PAD_RATIO, boxOf, inkPath, inkPicture, penShown, readHandwriting, solidColour } from './ink'
import type { Box, Inbox } from './ink'
import { plotsFrom } from './plots'
import { recognize } from './shapes'
import { readSketch, shapePoints } from './sketch'
import type { SketchRead } from './sketch'
import { useSize } from './use-size'
import { Area } from './board-ui'
import type { Pt, Shape } from './shapes'
import type { Dims, SolidKind } from './solids'

type Item =
  | { id: number; kind: 'ink'; colour: string; width: number; pts: Pt[] }
  | { id: number; kind: 'shape'; colour: string; width: number; shape: Shape; pts?: Pt[] }
  | { id: number; kind: 'graph'; x: number; y: number; w: number; h: number; formula: string }

interface Tag {
  id: number
  x: number
  y: number
  text: string
}

type Reading =
  | { state: 'waiting' }
  | { state: 'reading' }
  | { state: 'read'; formula: string; read: string }
  | { state: 'failed'; message: string }

const COLOUR_NAMES = ['Chalk white', 'Yellow', 'Blue', 'Pink', 'Green']

let seq = 1

/* ---------- Spotting solids in a sketch ---------- */

interface SolidHint {
  key: string
  kind: SolidKind
  dims: Dims
  box: Box
}

const shapeBox = (s: Shape): Box => {
  if (s.kind === 'ellipse') return { minX: s.cx - s.rx, minY: s.cy - s.ry, maxX: s.cx + s.rx, maxY: s.cy + s.ry }
  const pts = s.kind === 'line' ? [s.a, s.b] : s.points
  return boxOf([pts])!
}
const union = (a: Box, b: Box): Box => ({
  minX: Math.min(a.minX, b.minX),
  minY: Math.min(a.minY, b.minY),
  maxX: Math.max(a.maxX, b.maxX),
  maxY: Math.max(a.maxY, b.maxY),
})
const similar = (a: number, b: number, tol = 0.35) => Math.abs(a - b) <= tol * Math.max(a, b)
/** Pixel sizes to whole-ish centimetres, the largest about 6 cm. */
const toCm = (px: number, largest: number) => Math.max(1, Math.round((px / largest) * 12) / 2)

function findSolid(items: Item[]): SolidHint | null {
  const shapes = items.filter((i): i is Extract<Item, { kind: 'shape' }> => i.kind === 'shape')
  const quads = shapes.filter((s) => s.shape.kind === 'polygon' && s.shape.points.length === 4)
  const rounds = shapes.filter((s) => s.shape.kind === 'ellipse')
  const tris = shapes.filter((s) => s.shape.kind === 'polygon' && s.shape.points.length === 3)

  // Two similar boxes, one set back diagonally: a cube or cuboid.
  for (let i = 0; i < quads.length; i++) {
    for (let j = i + 1; j < quads.length; j++) {
      const A = shapeBox(quads[i].shape)
      const B = shapeBox(quads[j].shape)
      const aw = A.maxX - A.minX
      const ah = A.maxY - A.minY
      const bw = B.maxX - B.minX
      const bh = B.maxY - B.minY
      if (!similar(aw, bw) || !similar(ah, bh)) continue
      const dx = (B.minX + B.maxX - A.minX - A.maxX) / 2
      const dy = (B.minY + B.maxY - A.minY - A.maxY) / 2
      const gap = Math.hypot(dx, dy)
      const size = Math.max(aw, ah)
      if (gap < size * 0.12 || gap > size * 0.95 || Math.abs(dx) < aw * 0.08 || Math.abs(dy) < ah * 0.08) continue
      const w = (aw + bw) / 2
      const h = (ah + bh) / 2
      const depth = gap * 2 // drawn at an angle, depth looks about half its length
      const largest = Math.max(w, h, depth)
      const cube = similar(w, h, 0.18) && similar(w, depth, 0.35)
      return {
        key: `${quads[i].id}-${quads[j].id}`,
        kind: cube ? 'cube' : 'cuboid',
        dims: cube ? { a: 5, b: 5, c: 5 } : { a: toCm(w, largest), b: toCm(depth, largest), c: toCm(h, largest) },
        box: union(A, B),
      }
    }
  }
  // Two similar ellipses, one above the other: a cylinder.
  for (let i = 0; i < rounds.length; i++) {
    for (let j = i + 1; j < rounds.length; j++) {
      const a = rounds[i].shape as Extract<Shape, { kind: 'ellipse' }>
      const b = rounds[j].shape as Extract<Shape, { kind: 'ellipse' }>
      const rise = Math.abs(a.cy - b.cy)
      if (!similar(a.rx, b.rx, 0.3) || Math.abs(a.cx - b.cx) > a.rx * 0.4 || rise < Math.max(a.ry, b.ry) * 1.5) continue
      const r = (a.rx + b.rx) / 2
      const largest = Math.max(r * 2, rise)
      return {
        key: `${rounds[i].id}-${rounds[j].id}`,
        kind: 'cylinder',
        dims: { a: toCm(r, largest), b: toCm(r, largest), c: toCm(rise, largest) },
        box: union(shapeBox(a), shapeBox(b)),
      }
    }
  }
  // A triangle standing on an ellipse: a cone.
  for (const t of tris) {
    for (const e of rounds) {
      const T = shapeBox(t.shape)
      const el = e.shape as Extract<Shape, { kind: 'ellipse' }>
      const tw = T.maxX - T.minX
      if (!similar(tw, el.rx * 2, 0.35) || Math.abs((T.minX + T.maxX) / 2 - el.cx) > el.rx * 0.35) continue
      if (Math.abs(T.maxY - el.cy) > el.ry * 1.6 || T.minY > el.cy) continue
      const height = el.cy - T.minY
      const largest = Math.max(el.rx * 2, height)
      return {
        key: `${t.id}-${e.id}`,
        kind: 'cone',
        dims: { a: toCm(el.rx, largest), b: toCm(el.rx, largest), c: toCm(height, largest) },
        box: union(T, shapeBox(el)),
      }
    }
  }
  return null
}

const SOLID_NAMES: Record<SolidKind, string> = {
  cube: 'Cube', cuboid: 'Cuboid', pyramid: 'Pyramid', prism: 'Prism', cylinder: 'Cylinder', cone: 'Cone', sphere: 'Sphere',
}

/* ---------- Drawing ---------- */

function ShapeView({ item }: { item: Extract<Item, { kind: 'shape' }> }) {
  const common = {
    fill: 'none',
    stroke: penShown(item.colour),
    strokeWidth: item.width,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    pathLength: 1,
    className: 'board-snap',
    'data-item': item.id,
  }
  const s = item.shape
  if (s.kind === 'line') return <line x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} {...common} />
  if (s.kind === 'ellipse') return <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} {...common} />
  return <polygon points={s.points.map((p) => `${p.x},${p.y}`).join(' ')} {...common} />
}

function GraphCard({ item, onOpen }: { item: Extract<Item, { kind: 'graph' }>; onOpen: (formula: string) => void }) {
  const plots = useMemo(() => plotsFrom([item.formula]), [item.formula])
  return (
    <foreignObject x={item.x} y={item.y} width={item.w} height={item.h} data-item={item.id}>
      <div data-item={item.id} className="animate-pop relative flex h-full w-full flex-col overflow-hidden rounded-lg border border-b-hi/50 bg-b-app shadow-2xl">
        <div className="flex items-center justify-between gap-2 px-3 py-1.5">
          <span className="truncate font-serif text-lg italic text-b-hi">{plots[0]?.label ?? item.formula}</span>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onOpen(item.formula)}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-b-ink/10 px-2 py-1 text-xs font-semibold text-b-ink hover:bg-b-ink/20"
          >
            <LineChart className="size-3.5" /> Open in Graph
          </button>
        </div>
        <GraphCanvas plots={plots} className="min-h-0 flex-1" />
      </div>
    </foreignObject>
  )
}

function tagSpot(shape: Shape): Pt {
  const b = shapeBox(shape)
  return { x: (b.minX + b.maxX) / 2, y: b.minY - 18 }
}

export function Whiteboard({
  hint,
  inbox,
  onFormula,
  onSolid,
  onPart,
}: {
  hint?: string
  inbox?: Inbox
  onFormula?: (formula: string) => void
  onSolid?: (solid: { kind: SolidKind; dims: Dims }) => void
  /** The page's drawing, read as the outline of a part to model in 3D. */
  onPart?: (sketch: SketchRead & { png: string | null }) => void
}) {
  const [pages, setPages] = useState<Item[][]>([[]])
  const [page, setPage] = useState(0)
  const [draft, setDraft] = useState<Pt[] | null>(null)
  const [remote, setRemote] = useState<Record<string, { pts: Pt[]; colour: string; width: number }>>({})
  const [tags, setTags] = useState<Tag[]>([])
  const [colour, setColour] = useState(INK_COLOURS[0])
  const [width, setWidth] = useState(INK_WIDTHS[1])
  const [mode, setMode] = useState<'pen' | 'maths' | 'eraser'>('pen')
  const [magic, setMagic] = useState(true)
  const [maths, setMaths] = useState<number[]>([])
  const [reading, setReading] = useState<Reading>({ state: 'waiting' })
  const [dismissed, setDismissed] = useState<string[]>([])
  const [partNote, setPartNote] = useState<string | null>(null)
  const partTimer = useRef(0)
  const [gearsOn, setGearsOn] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const [frameRef, frame] = useSize<HTMLDivElement>()
  const points = useRef<Pt[]>([])
  const drawing = useRef(false)
  const readTimer = useRef(0)
  const readTicket = useRef(0)
  // The latest values for callbacks that outlive a render (timers, tablet ink).
  const live = useRef({ magic, page, maths, pages })
  useEffect(() => {
    live.current = { magic, page, maths, pages }
  })

  const items = pages[page]
  const setItems = (fn: (all: Item[]) => Item[], on = page) => setPages((ps) => ps.map((p, i) => (i === on ? fn(p) : p)))

  /* ---------- Committing strokes ---------- */

  function showTag(id: number, spot: Pt, text: string) {
    setTags((t) => [...t, { id, x: spot.x, y: Math.max(16, spot.y), text }])
    window.setTimeout(() => setTags((t) => t.filter((x) => x.id !== id)), 1800)
  }

  function commit(pts: Pt[], c: string, w: number, asMaths: boolean, on: number, useMagic: boolean) {
    const id = seq++
    if (asMaths) {
      setItems((all) => [...all, { id, kind: 'ink', colour: c, width: w, pts }], on)
      const group = [...live.current.maths, id]
      live.current.maths = group
      setMaths(group)
      setReading({ state: 'waiting' })
      window.clearTimeout(readTimer.current)
      readTimer.current = window.setTimeout(() => void readGroup(group, on), 1400)
      return
    }
    const shape = useMagic ? recognize(pts) : null
    if (shape) {
      setItems((all) => [...all, { id, kind: 'shape', colour: c, width: w, shape, pts }], on)
      showTag(id, tagSpot(shape), shape.name)
    } else {
      setItems((all) => [...all, { id, kind: 'ink', colour: c, width: w, pts }], on)
    }
  }

  async function readGroup(group: number[], on: number) {
    const ticket = ++readTicket.current
    const strokes = (live.current.pages[on] ?? [])
      .filter((i): i is Extract<Item, { kind: 'ink' }> => i.kind === 'ink' && group.includes(i.id))
      .map((i) => i.pts)
    const png = inkPicture(strokes)
    if (!png) return
    setReading({ state: 'reading' })
    const r = await readHandwriting(png)
    if (ticket !== readTicket.current) return
    if ('error' in r) setReading({ state: 'failed', message: r.error })
    else if (!r.formula) setReading({ state: 'failed', message: r.read ? `I read “${r.read}”, which isn’t a graph of y.` : 'I couldn’t read that. Write it a little bigger.' })
    else setReading({ state: 'read', formula: r.formula, read: r.read })
  }

  function note(text: string) {
    setPartNote(text)
    window.clearTimeout(partTimer.current)
    partTimer.current = window.setTimeout(() => setPartNote(null), 4000)
  }

  /** Round shapes on this page: the gears, when gears are on. */
  const circles = useMemo<DrawnCircle[]>(
    () =>
      items.flatMap((i) =>
        i.kind === 'shape' && i.shape.kind === 'ellipse' && isRound(i.shape.rx, i.shape.ry)
          ? [{ id: i.id, cx: i.shape.cx, cy: i.shape.cy, r: (i.shape.rx + i.shape.ry) / 2 }]
          : [],
      ),
    [items],
  )
  const belts = useMemo(
    () =>
      beltsFrom(
        circles,
        items.flatMap((i): DrawnLine[] => (i.kind === 'shape' && i.shape.kind === 'line' ? [{ id: i.id, a: i.shape.a, b: i.shape.b }] : [])),
      ),
    [circles, items],
  )
  const showGears = gearsOn && circles.length > 0
  /** Drawn circles and belt lines: the machine draws them while gears are on. */
  const inMachine = useMemo(() => new Set([...circles.map((c) => c.id), ...belts.flatMap((b) => b.lines)]), [circles, belts])

  function makeGears() {
    if (gearsOn) {
      setGearsOn(false)
      return
    }
    if (circles.length < 2) {
      note(
        magic
          ? 'Draw two or more circles touching each other, or joined by a line for a belt, then press Make gears.'
          : 'Turn Shape magic on, draw two or more circles touching each other or joined by a line, then press Make gears.',
      )
      return
    }
    setPartNote(null)
    setGearsOn(true)
  }

  /** Read everything on this page (except maths writing) as a part's outline. */
  function makePart() {
    if (!onPart) return
    const strokes = items
      // A neatened shape's own ink is used, so Shape magic never hides a feature from the part.
      .map((i) => (i.kind === 'ink' && !maths.includes(i.id) ? i.pts : i.kind === 'shape' ? (i.pts ?? shapePoints(i.shape)) : null))
      .filter((s): s is Pt[] => s !== null)
    const r = readSketch(strokes)
    if ('error' in r) {
      note(r.error)
      return
    }
    setPartNote(null)
    onPart({ ...r, png: inkPicture(strokes) })
  }

  function endMaths() {
    window.clearTimeout(readTimer.current)
    readTicket.current++
    live.current.maths = []
    setMaths([])
    setReading({ state: 'waiting' })
  }

  const mathBox = useMemo(() => {
    const strokes = items.filter((i): i is Extract<Item, { kind: 'ink' }> => i.kind === 'ink' && maths.includes(i.id)).map((i) => i.pts)
    return boxOf(strokes)
  }, [items, maths])

  function plotHere(formula: string) {
    const svg = svgRef.current
    if (!svg || !mathBox) return
    const W = svg.clientWidth
    const H = svg.clientHeight
    const w = Math.min(440, W * 0.42)
    const h = w * 0.68
    const right = mathBox.maxX + 30 + w < W - 20
    const x = right ? mathBox.maxX + 30 : Math.max(20, Math.min(mathBox.minX, W - w - 20))
    const y = right ? Math.max(20, Math.min(mathBox.minY - 20, H - h - 20)) : Math.min(mathBox.maxY + 24, H - h - 20)
    setItems((all) => [...all, { id: seq++, kind: 'graph', x, y, w, h, formula }])
    endMaths()
  }

  /* ---------- Tablet ink ---------- */

  useEffect(() => {
    if (!inbox) return
    return inbox.subscribe((e) => {
      const svg = svgRef.current
      if (e.type === 'clear') {
        setPages((ps) => ps.map((p, i) => (i === live.current.page ? [] : p)))
        return
      }
      if (!svg) return
      // The tablet's 16:9 pad, fitted into the middle of the board.
      const W = svg.clientWidth
      const H = svg.clientHeight
      const fw = Math.min(W, H * PAD_RATIO)
      const fh = fw / PAD_RATIO
      const ox = (W - fw) / 2
      const oy = (H - fh) / 2
      const pts = e.pts.map(([x, y]) => ({ x: Math.round(ox + x * fw), y: Math.round(oy + y * fh) }))
      const w = Math.max(2, Math.round(e.width * (fw / 1280)) * 2)
      if (!e.done) {
        setRemote((r) => ({ ...r, [e.id]: { pts, colour: e.colour, width: w } }))
        return
      }
      setRemote((r) => {
        const next = { ...r }
        delete next[e.id]
        return next
      })
      if (pts.length) commit(pts, e.colour, w, false, live.current.page, live.current.magic)
    })
    // commit only uses refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inbox])

  useEffect(() => () => window.clearTimeout(readTimer.current), [])

  /* ---------- Pointer ---------- */

  const at = (e: ReactPointerEvent<SVGSVGElement>): Pt => {
    const box = e.currentTarget.getBoundingClientRect()
    return { x: Math.round(e.clientX - box.left), y: Math.round(e.clientY - box.top) }
  }

  function eraseAt(e: ReactPointerEvent<SVGSVGElement>) {
    const el = document.elementFromPoint(e.clientX, e.clientY)
    const id = el?.closest('[data-item]')?.getAttribute('data-item')
    if (id) setItems((all) => all.filter((it) => it.id !== Number(id)))
  }

  function down(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    if (mode === 'eraser') {
      eraseAt(e)
      return
    }
    window.clearTimeout(readTimer.current)
    points.current = [at(e)]
    setDraft(points.current)
  }

  function move(e: ReactPointerEvent<SVGSVGElement>) {
    if (!drawing.current) return
    if (mode === 'eraser') {
      eraseAt(e)
      return
    }
    const p = at(e)
    const last = points.current[points.current.length - 1]
    if (last && Math.abs(p.x - last.x) + Math.abs(p.y - last.y) < 2) return
    points.current = [...points.current, p]
    setDraft(points.current)
  }

  function up() {
    if (!drawing.current) return
    drawing.current = false
    const pts = points.current
    points.current = []
    setDraft(null)
    if (mode === 'eraser' || pts.length === 0) return
    commit(pts, colour, width, mode === 'maths', page, magic)
  }

  /* ---------- Pages and saving ---------- */

  function goTo(n: number) {
    endMaths()
    setGearsOn(false)
    setPage(n)
  }

  function save() {
    const svg = svgRef.current
    if (!svg) return
    const canvas = document.createElement('canvas')
    canvas.width = svg.clientWidth * 2
    canvas.height = svg.clientHeight * 2
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.scale(2, 2)
    ctx.fillStyle = solidColour('var(--b-work)', svg)
    ctx.fillRect(0, 0, svg.clientWidth, svg.clientHeight)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const it of items) {
      if (it.kind === 'graph') {
        ctx.strokeStyle = solidColour('var(--b-hi)', svg)
        ctx.lineWidth = 2
        ctx.strokeRect(it.x, it.y, it.w, it.h)
        ctx.fillStyle = solidColour('var(--b-hi)', svg)
        ctx.font = 'italic 20px serif'
        ctx.fillText(plotsFrom([it.formula])[0]?.label ?? it.formula, it.x + 14, it.y + 30)
        continue
      }
      ctx.strokeStyle = solidColour(penShown(it.colour), svg)
      ctx.lineWidth = it.width
      if (it.kind === 'ink') ctx.stroke(new Path2D(inkPath(it.pts)))
      else {
        const s = it.shape
        ctx.beginPath()
        if (s.kind === 'line') {
          ctx.moveTo(s.a.x, s.a.y)
          ctx.lineTo(s.b.x, s.b.y)
        } else if (s.kind === 'ellipse') ctx.ellipse(s.cx, s.cy, s.rx, s.ry, 0, 0, Math.PI * 2)
        else {
          s.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
          ctx.closePath()
        }
        ctx.stroke()
      }
    }
    const a = document.createElement('a')
    a.href = canvas.toDataURL('image/png')
    a.download = `boardos-page-${page + 1}.png`
    a.click()
  }

  const solid = findSolid(items)
  const showSolid = solid && !dismissed.includes(solid.key) && onSolid
  const empty = items.length === 0 && !draft && Object.keys(remote).length === 0

  return (
    <Area
      className="h-full"
      icon={<Pencil className="size-4" />}
      title={mode === 'maths' ? 'Maths pen · write an equation' : mode === 'eraser' ? 'Eraser · touch a drawing to remove it' : 'Draw'}
      tools={
        <>
        <div className="flex items-center">
          <PenButton label="Previous page" disabled={page === 0} onClick={() => goTo(page - 1)}>
            <ChevronLeft className="size-5" />
          </PenButton>
          <span className="min-w-16 text-center text-sm text-b-ink/75 tabular-nums">
            Page {page + 1} of {pages.length}
          </span>
          <PenButton label="Next page" disabled={page >= pages.length - 1} onClick={() => goTo(page + 1)}>
            <ChevronRight className="size-5" />
          </PenButton>
          <PenButton
            label="New page"
            onClick={() => {
              setPages((ps) => [...ps, []])
              goTo(pages.length)
            }}
          >
            <FilePlus2 className="size-5" />
          </PenButton>
        </div>
        <button
          type="button"
          aria-pressed={magic}
          onClick={() => setMagic((m) => !m)}
          className={cn(
            'mx-1 flex h-9 items-center gap-2 rounded-md px-3 text-sm font-semibold',
            magic ? 'bg-b-hi/15 text-b-hi' : 'text-b-ink/60 hover:bg-b-ink/10 hover:text-b-ink',
          )}
        >
          <Sparkles className="size-4.5" />
          Shape magic {magic ? 'on' : 'off'}
        </button>
        {onPart ? (
          <button
            type="button"
            onClick={makePart}
            disabled={!items.some((i) => i.kind !== 'graph')}
            title="Read this page as the outline of a part and make it 3D"
            className="mr-1 flex h-9 items-center gap-2 rounded-md border border-b-hi/50 px-3 text-sm font-semibold text-b-hi hover:bg-b-hi/10 disabled:opacity-35"
          >
            <BoxIcon className="size-4.5" />
            Make a 3D part
          </button>
        ) : null}
        <button
          type="button"
          aria-pressed={showGears}
          onClick={makeGears}
          title="Turn circles drawn touching each other into gears that turn"
          className={cn(
            'mr-1 flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-semibold',
            showGears ? 'border-b-hi bg-b-hi text-b-on-hi' : 'border-b-hi/50 text-b-hi hover:bg-b-hi/10',
          )}
        >
          <Cog className="size-4.5" />
          {showGears ? 'Gears on' : 'Make gears'}
        </button>
        <PenButton label="Save this page as a picture" onClick={save} disabled={!items.length}>
          <Download className="size-5" />
        </PenButton>
        <PenButton label="Undo" onClick={() => setItems((all) => all.slice(0, -1))} disabled={!items.length}>
          <Undo2 className="size-5" />
        </PenButton>
        <PenButton
          label="Clear this page"
          onClick={() => {
            endMaths()
            setItems(() => [])
          }}
          disabled={!items.length}
        >
          <Trash2 className="size-5" />
        </PenButton>
        </>
      }
    >
    <div ref={frameRef} className="absolute inset-0 overflow-hidden bg-b-work">
      <svg
        ref={svgRef}
        className={cn('absolute inset-0 size-full touch-none', mode === 'eraser' ? 'cursor-cell' : 'cursor-crosshair')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        role="img"
        aria-label={`Drawing board, page ${page + 1} of ${pages.length}`}
      >
        {items.map((it) =>
          it.kind === 'ink' ? (
            <path
              key={it.id}
              d={inkPath(it.pts)}
              fill="none"
              stroke={penShown(it.colour)}
              strokeWidth={it.width}
              strokeLinecap="round"
              strokeLinejoin="round"
              data-item={it.id}
            />
          ) : it.kind === 'shape' ? (
            showGears && inMachine.has(it.id) ? null : <ShapeView key={it.id} item={it} />
          ) : (
            <GraphCard key={it.id} item={it} onOpen={(f) => onFormula?.(f)} />
          ),
        )}
        {Object.entries(remote).map(([id, r]) => (
          <path key={id} d={inkPath(r.pts)} fill="none" stroke={penShown(r.colour)} strokeWidth={r.width} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {draft ? (
          <path d={inkPath(draft)} fill="none" stroke={penShown(colour)} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" opacity={0.9} />
        ) : null}
        {mathBox ? (
          <rect
            x={mathBox.minX - 16}
            y={mathBox.minY - 16}
            width={mathBox.maxX - mathBox.minX + 32}
            height={mathBox.maxY - mathBox.minY + 32}
            rx={14}
            fill="rgb(250 204 21 / 0.04)"
            stroke="var(--b-hi)"
            strokeOpacity={0.6}
            strokeDasharray="8 6"
          />
        ) : null}
        {showSolid ? (
          <rect
            x={solid.box.minX - 18}
            y={solid.box.minY - 18}
            width={solid.box.maxX - solid.box.minX + 36}
            height={solid.box.maxY - solid.box.minY + 36}
            rx={16}
            fill="none"
            stroke="#4ade80"
            strokeOpacity={0.7}
            strokeDasharray="8 6"
          />
        ) : null}
        {tags.map((t) => (
          <g key={t.id} className="board-tag" style={{ transformOrigin: `${t.x}px ${t.y}px` }}>
            <rect x={t.x - 52} y={t.y - 17} width={104} height={28} rx={14} fill="var(--b-hi)" />
            <text x={t.x} y={t.y + 2} textAnchor="middle" fontSize={14} fontWeight={700} fill="#1a1a1a">
              {t.text}
            </text>
          </g>
        ))}
      </svg>

      {showGears ? <GearView circles={circles} belts={belts} onClose={() => setGearsOn(false)} /> : null}

      {/* What the AI read, under the handwriting. */}
      {mathBox && reading.state !== 'waiting' ? (
        <div
          className="animate-pop absolute z-10 flex max-w-md items-center gap-2 rounded-lg border border-b-hi/40 bg-b-side p-2 pl-3.5 shadow-2xl"
          style={popAt(mathBox, frame.h)}
        >
          {reading.state === 'reading' ? (
            <span className="flex items-center gap-2 py-1.5 text-sm font-semibold text-b-ink/80">
              <Loader2 className="size-4 animate-spin" /> Reading your writing…
            </span>
          ) : reading.state === 'read' ? (
            <>
              <span className="font-serif text-lg italic text-b-hi">y = {reading.formula}</span>
              <button type="button" onClick={() => plotHere(reading.formula)} className="h-9 rounded-md bg-b-hi px-3 text-sm font-bold text-b-on-hi hover:bg-b-hi-hover">
                Plot it here
              </button>
              <button
                type="button"
                onClick={() => {
                  onFormula?.(reading.formula)
                  endMaths()
                }}
                className="h-9 rounded-md border border-b-ink/15 px-3 text-sm font-semibold text-b-ink/85 hover:bg-b-ink/10"
              >
                Graph with sliders
              </button>
            </>
          ) : (
            <span className="py-1.5 text-sm text-b-bad">{reading.message}</span>
          )}
          <button type="button" aria-label="Done with this writing" onClick={endMaths} className="grid size-8 place-items-center rounded-lg text-b-ink/50 hover:bg-b-ink/10 hover:text-b-ink">
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {showSolid ? (
        <div
          className="animate-pop absolute z-10 flex items-center gap-2 rounded-lg border border-[#4ade80]/50 bg-b-side p-2 pl-3.5 shadow-2xl"
          style={popAt(solid.box, frame.h)}
        >
          <span className="text-sm font-semibold text-b-good">{SOLID_NAMES[solid.kind]} spotted</span>
          <button
            type="button"
            onClick={() => {
              onSolid({ kind: solid.kind, dims: solid.dims })
              setDismissed((d) => [...d, solid.key])
            }}
            className="h-9 rounded-md bg-[#4ade80] px-3 text-sm font-bold text-[#0b1813] hover:bg-[#86efac]"
          >
            Make it 3D
          </button>
          <button type="button" aria-label="Not now" onClick={() => setDismissed((d) => [...d, solid.key])} className="grid size-8 place-items-center rounded-lg text-b-ink/50 hover:bg-b-ink/10 hover:text-b-ink">
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {partNote ? (
        <div role="status" className="animate-pop absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-lg border border-b-hi/50 bg-b-side px-4 py-2.5 text-sm font-semibold text-b-hint shadow-2xl">
          {partNote}
        </div>
      ) : null}

      {empty ? (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-8 text-center">
          <div className="max-w-2xl">
            <p className="font-display text-3xl text-b-ink/35">Draw on the board</p>
            <p className="mt-2 text-lg text-b-ink/30">
              {mode === 'maths'
                ? 'Write an equation such as y = x² − 3. BoardOS reads it and plots it.'
                : (hint ?? 'Sketch a triangle, square or circle and Shape magic neatens it. Draw a cube or cylinder to make it 3D, or the outline of a part and press “Make a 3D part”. Draw circles touching each other, or joined by a line for a belt, and press “Make gears”. Use the Σ pen to write an equation.')}
            </p>
          </div>
        </div>
      ) : null}

      {/* Pen controls on the left edge. */}
      <div className="absolute left-2 top-2 flex flex-col gap-1 rounded-md border border-b-shade/40 bg-b-side/95 p-1 shadow-lg">
        <PenButton label="Pen" active={mode === 'pen'} onClick={() => setMode('pen')}>
          <Pencil className="size-5" />
        </PenButton>
        <PenButton label="Maths pen: write an equation to plot it" active={mode === 'maths'} onClick={() => setMode('maths')}>
          <Sigma className="size-5" />
        </PenButton>
        <PenButton label="Eraser: touch a drawing to remove it" active={mode === 'eraser'} onClick={() => setMode('eraser')}>
          <Eraser className="size-5" />
        </PenButton>
        <span className="mx-1 h-px bg-b-ink/10" />
        {INK_COLOURS.map((c, i) => (
          <button
            key={c}
            type="button"
            title={COLOUR_NAMES[i]}
            aria-label={COLOUR_NAMES[i]}
            aria-pressed={colour === c}
            onClick={() => {
              setColour(c)
              if (mode === 'eraser') setMode('pen')
            }}
            className={cn('mx-auto size-8 rounded-full border-2 border-transparent', colour === c && mode !== 'eraser' && 'border-b-ink ring-2 ring-b-ink/30')}
            style={{ background: penShown(c) }}
          />
        ))}
        <span className="mx-1 h-px bg-b-ink/10" />
        {INK_WIDTHS.map((w) => (
          <PenButton key={w} label={`Line ${w}px`} active={width === w} onClick={() => setWidth(w)}>
            <span className="rounded-full bg-current" style={{ width: w + 4, height: w + 4 }} />
          </PenButton>
        ))}
      </div>

    </div>
    </Area>
  )
}

function PenButton({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'grid size-10 place-items-center rounded-md text-b-ink/75 hover:bg-b-ink/10 hover:text-b-ink disabled:opacity-35',
        active && 'bg-b-hi/15 text-b-hi hover:bg-b-hi/20 hover:text-b-hi',
      )}
    >
      {children}
    </button>
  )
}

/** Where a pop-up goes: under the drawing, or over it when the drawing is near the bottom. */
function popAt(box: Box, height: number): React.CSSProperties {
  const left = Math.max(12, box.minX - 16)
  if (height && box.maxY + 24 + 64 > height) {
    // A drawing that fills the board top to bottom: sit inside its bottom edge.
    const top = box.minY - 24 - 64 < 0 ? height - 12 : box.minY - 24
    return { left, top, transform: 'translateY(-100%)' }
  }
  return { left, top: box.maxY + 24 }
}
