// The BoardOS 3D tool: pick or sketch a solid, turn it with a finger, take it
// apart, unfold its net, or slice it with a plane to see the cross-section
// with its true sides, angles and area.
import { Box, MousePointerClick, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { cn } from '@/lib/utils'
import {
  DEFAULT_DIMS,
  DIM_FIELDS,
  SOLIDS,
  add,
  buildSolid,
  centroid,
  describeSection,
  dot,
  factsOf,
  len,
  netOf,
  normalOf,
  planeAxes,
  planeFrom,
  polygonsOf,
  reach,
  scale,
  slice,
  sub,
  unit,
  edgeMiddle,
  labelsOf,
} from './solids'
import type { Dims, NetPiece, SolidKind, SolidLabel, V2, V3 } from './solids'
import { useSize } from './use-size'
import { describePick, edgesOf, partOfFace, pointName, pointsOf, rimOf } from './parts'
import type { Pick } from './parts'
import { Area, IconButton, Panel, PartCard, Segmented, Sidebar } from './board-ui'

type Mode = 'turn' | 'apart' | 'slice' | 'net'

/** A solid sent from outside, e.g. a cube spotted in a sketch. */
export interface IncomingSolid {
  id: number
  kind: SolidKind
  dims: Dims
}

const PRESETS: { label: string; tilt: number; turn: number }[] = [
  { label: 'Flat', tilt: 0, turn: 0 },
  { label: 'Upright', tilt: 90, turn: 0 },
  { label: 'Diagonal', tilt: 90, turn: 45 },
  { label: 'Slanted', tilt: 45, turn: 0 },
  { label: 'Corner', tilt: 54.74, turn: 45 },
]

const LIGHT = unit([-0.5, 0.8, 0.9])

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const shade = (hex: string, k: number) => {
  const [r, g, b] = hexRgb(hex)
  return `rgb(${Math.round(r * k)} ${Math.round(g * k)} ${Math.round(b * k)})`
}

const f1 = (n: number) => String(Math.round(n * 10) / 10)

export function SolidTool({
  incoming,
  active = true,
  switcher,
}: {
  incoming?: IncomingSolid | null
  active?: boolean
  /** The School solids / Engineering switch, shown at the top of the sidebar. */
  switcher?: React.ReactNode
}) {
  const [kind, setKind] = useState<SolidKind>('cube')
  const [dims, setDims] = useState<Dims>(DEFAULT_DIMS.cube)
  const [mode, setMode] = useState<Mode>('turn')
  const [rot, setRot] = useState({ yaw: 0.6, pitch: 0.42 })
  const [spin, setSpin] = useState(true)
  const [hidden, setHidden] = useState(true)
  const [letters, setLetters] = useState(true)
  const [labels, setLabels] = useState(true)
  const [apart, setApart] = useState(0.5)
  const [tilt, setTilt] = useState(54.74)
  const [turn, setTurn] = useState(45)
  const [at, setAt] = useState(0.5)
  const [gap, setGap] = useState(0.35)
  const [seen, setSeen] = useState<number | null>(() => incoming?.id ?? null)
  const [pick, setPick] = useState<Pick | null>(null)
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number; moved: boolean } | null>(null)
  const [ref, { w, h }] = useSize<HTMLDivElement>()

  // A solid sketched on the drawing board arrives here, once.
  if (incoming && incoming.id !== seen) {
    setSeen(incoming.id)
    setKind(incoming.kind)
    setDims(incoming.dims)
    setMode('turn')
    setSpin(true)
    setPick(null)
  }

  useEffect(() => {
    if (!spin || !active) return
    let frame = 0
    let last = performance.now()
    const step = (t: number) => {
      const dt = t - last
      last = t
      if (!drag.current) setRot((r) => ({ ...r, yaw: r.yaw + dt * 0.00045 }))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [spin, active])

  const meta = SOLIDS.find((s) => s.kind === kind)!
  const solid = useMemo(() => buildSolid(kind, dims), [kind, dims])
  const facts = factsOf(kind, dims)
  const radius = Math.max(...solid.vertices.map(len))
  const normal = planeFrom(tilt, turn)
  const [lo, hi] = reach(solid, normal)
  const cut = useMemo(
    () => (mode === 'slice' ? slice(solid, { n: normal, d: lo + (hi - lo) * (0.02 + at * 0.96) }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, solid, tilt, turn, at],
  )
  const info = cut ? describeSection(cut.flat) : null

  /* ---------- Projection ---------- */
  const k = (Math.min(w, h) * 0.36) / (radius || 1)
  const dist = radius * 7
  const cy = Math.cos(rot.yaw)
  const sy = Math.sin(rot.yaw)
  const cp = Math.cos(rot.pitch)
  const sp = Math.sin(rot.pitch)
  const turnV = (p: V3): V3 => {
    const x1 = p[0] * cy + p[2] * sy
    const z1 = -p[0] * sy + p[2] * cy
    return [x1, p[1] * cp - z1 * sp, p[1] * sp + z1 * cp]
  }
  // With a part card open on the left, the solid moves right to make room.
  const midX = mode === 'turn' && pick && w > 900 ? w / 2 + 200 : w / 2
  const toScreen = (p: V3) => {
    const r = turnV(p)
    const persp = dist / (dist - r[2])
    return { x: midX + r[0] * k * persp, y: h / 2 - r[1] * k * persp, z: r[2] }
  }

  interface Face {
    pts: V3[]
    fill: string
    stroke: string
    alpha: number
    cap?: boolean
    /** Which face of the solid this is, in Turn mode. */
    index?: number
  }

  const faces: Face[] = []
  const pushFace = (poly: V3[], offset: V3, alpha: number, cap = false, index?: number) => {
    const moved = poly.map((p) => add(p, offset))
    const n = turnV(normalOf(moved))
    const light = 0.35 + 0.65 * Math.max(0, dot(n, LIGHT))
    const colour = cap ? '#fde047' : meta.colour
    faces.push({
      pts: moved,
      fill: shade(colour, cap ? 0.75 + 0.25 * light : light),
      stroke: solid.curved && !cap ? shade(colour, light) : cap ? 'var(--b-hi)' : 'rgb(var(--b-ink-rgb) / 0.85)',
      alpha,
      cap,
      index,
    })
  }

  const centre = centroid(solid.vertices)
  if (mode === 'slice' && cut) {
    const lift = scale(normal, gap * radius * 0.9)
    cut.below.forEach((p, i) => pushFace(p, [0, 0, 0], 1, i === cut.below.length - 1 && cut.section.length > 0))
    cut.above.forEach((p, i) => pushFace(p, lift, 0.38, i === cut.above.length - 1 && cut.section.length > 0))
  } else {
    polygonsOf(solid).forEach((poly, i) => {
      const out = mode === 'apart' ? scale(unit(sub(centroid(poly), centre)), apart * radius * 0.9) : ([0, 0, 0] as V3)
      pushFace(poly, out, 1, false, mode === 'turn' ? i : undefined)
    })
  }
  const drawn = faces
    .map((f) => {
      const s = f.pts.map(toScreen)
      return { ...f, s, depth: s.reduce((acc, p) => acc + p.z, 0) / s.length }
    })
    .sort((a, b) => a.depth - b.depth)

  // Which faces look towards the viewer; only parts you can see can be tapped.
  const outward = polygonsOf(solid)
  const front = outward.map((p) => turnV(normalOf(p))[2] > 0)
  const picked = mode === 'turn' && pick ? describePick(kind, dims, solid, pick) : null

  // Dashed lines for the edges you can't see: how solids are drawn in class.
  const hiddenEdges: [V3, V3][] = []
  if (hidden && mode === 'turn' && !solid.curved) {
    for (const f of solid.faces) {
      const poly = f.map((i) => solid.vertices[i])
      const n = turnV(normalOf(poly))
      const out = dot(normalOf(poly), sub(centroid(poly), centre)) < 0 ? -1 : 1
      if (n[2] * out < 0) for (let i = 0; i < poly.length; i++) hiddenEdges.push([poly[i], poly[(i + 1) % poly.length]])
    }
  }

  // The cutting plane, drawn as a frame around the cut.
  let planeFrame: { x: number; y: number }[] = []
  if (mode === 'slice' && cut) {
    const [u, v] = planeAxes(normal)
    const o = scale(normal, lo + (hi - lo) * (0.02 + at * 0.96))
    const r = radius * 1.25
    planeFrame = [
      add(o, add(scale(u, r), scale(v, r))),
      add(o, add(scale(u, -r), scale(v, r))),
      add(o, add(scale(u, -r), scale(v, -r))),
      add(o, add(scale(u, r), scale(v, -r))),
    ].map(toScreen)
  }

  function down(e: ReactPointerEvent<SVGSVGElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, yaw: rot.yaw, pitch: rot.pitch, moved: false }
  }
  function move(e: ReactPointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (!d) return
    // A small wobble is still a tap, not a turn.
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return
    d.moved = true
    setRot({
      yaw: d.yaw + (e.clientX - d.x) * 0.01,
      pitch: Math.max(-1.45, Math.min(1.45, d.pitch + (e.clientY - d.y) * 0.01)),
    })
  }

  function up(e: ReactPointerEvent<SVGSVGElement>) {
    const d = drag.current
    drag.current = null
    if (!d || d.moved || mode !== 'turn') return
    const box = e.currentTarget.getBoundingClientRect()
    tap(e.clientX - box.left, e.clientY - box.top)
  }

  /** Work out what was tapped: a corner first, then an edge, then a face. */
  function tap(x: number, y: number) {
    const near = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - y)
    const seenPoint = (i: number) => solid.faces.some((f, fi) => f.includes(i) && front[fi])

    let best: { id: number; d: number } | null = null
    for (const i of pointsOf(solid)) {
      if (!seenPoint(i)) continue
      const dd = near(toScreen(solid.vertices[i]))
      if (dd < 20 && (!best || dd < best.d)) best = { id: i, d: dd }
    }
    if (best) {
      const id = best.id
      setSpin(false)
      setPick((p) => {
        if (solid.kind === 'cone' || !p || p.type !== 'points' || p.ids.length >= 3) return { type: 'points', ids: [id] }
        if (p.ids.includes(id)) {
          const ids = p.ids.filter((v) => v !== id)
          return ids.length ? { type: 'points', ids } : null
        }
        return { type: 'points', ids: [...p.ids, id] }
      })
      return
    }

    let edge: { a: number; b: number; d: number } | null = null
    for (const [a, b] of edgesOf(solid)) {
      if (!solid.faces.some((f, fi) => front[fi] && f.includes(a) && f.includes(b))) continue
      const dd = segmentDistance({ x, y }, toScreen(solid.vertices[a]), toScreen(solid.vertices[b]))
      if (dd < 11 && (!edge || dd < edge.d)) edge = { a, b, d: dd }
    }
    if (edge) {
      setSpin(false)
      setPick({ type: 'edge', a: edge.a, b: edge.b })
      return
    }

    for (let i = drawn.length - 1; i >= 0; i--) {
      const f = drawn[i]
      if (f.index !== undefined && inside({ x, y }, f.s)) {
        setSpin(false)
        setPick({ type: 'face', index: f.index })
        return
      }
    }
    setPick(null)
  }

  function choose(next: SolidKind) {
    setPick(null)
    setKind(next)
    setDims(DEFAULT_DIMS[next])
    if (next === 'sphere' && mode === 'net') setMode('turn')
  }

  const pathOf = (pts: { x: number; y: number }[]) => `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z`

  return (
    <div className="flex h-full min-h-0 gap-1 max-lg:flex-col">
      <Area
        className="flex-1"
        icon={<Box className="size-4" />}
        title={mode === 'net' ? `${meta.name} · net` : mode === 'turn' ? `${meta.name} · drag to turn, tap to explore` : `${meta.name} · drag to turn it`}
        tools={
          <>
            {mode !== 'net' ? (
              <>
                <IconButton label={spin ? 'Stop turning' : 'Turn by itself'} active={spin} onClick={() => setSpin((v) => !v)}>
                  {spin ? <Pause className="size-4.5" /> : <Play className="size-4.5" />}
                </IconButton>
                <IconButton label="Reset view" onClick={() => setRot({ yaw: 0.6, pitch: 0.42 })}>
                  <RotateCcw className="size-4.5" />
                </IconButton>
                <span className="mx-1 h-6 w-px bg-b-ink/10" />
              </>
            ) : null}
            <Segmented
              label="What to do with the solid"
              value={mode}
              onChange={setMode}
              options={[
                ['turn', 'Turn'],
                ['apart', 'Take apart'],
                ['slice', 'Slice'],
                ['net', 'Net', kind === 'sphere'],
              ]}
            />
          </>
        }
      >
      <div ref={ref} className="absolute inset-0 overflow-hidden">
        {mode === 'net' ? (
          <NetView pieces={netOf(kind, dims)} colour={meta.colour} w={w} h={h} />
        ) : w && h ? (
          <svg
            width={w}
            height={h}
            className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => (drag.current = null)}
            role="img"
            aria-label={`${meta.name}. Drag to turn it, tap a corner, edge or face to learn about it.`}
          >
            {planeFrame.length ? <path d={pathOf(planeFrame)} fill="rgb(253 224 71 / 0.07)" /> : null}
            {drawn.map((f, i) => (
              <path
                key={i}
                d={pathOf(f.s)}
                fill={f.fill}
                fillOpacity={f.alpha}
                stroke={f.stroke}
                strokeOpacity={f.alpha < 1 ? 0.5 : 1}
                strokeWidth={solid.curved && !f.cap ? 0.8 : f.cap ? 3 : 2}
                strokeLinejoin="round"
              />
            ))}
            {hiddenEdges.map(([a, b], i) => {
              const p = toScreen(a)
              const q = toScreen(b)
              return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="white" strokeOpacity={0.55} strokeWidth={1.5} strokeDasharray="7 6" />
            })}
            {planeFrame.length ? <path d={pathOf(planeFrame)} fill="none" stroke="var(--b-hi)" strokeOpacity={0.6} strokeWidth={1.5} strokeDasharray="10 6" /> : null}
            {mode === 'turn' && pick ? <PickMarks pick={pick} solid={solid} outward={outward} front={front} toScreen={toScreen} /> : null}
            {letters && mode === 'turn'
              ? solid.letters.map((l, i) => {
                  const v = solid.vertices[i]
                  const p = toScreen(add(v, scale(unit(sub(v, centre)), radius * 0.13)))
                  return (
                    <text key={l} x={p.x} y={p.y + 6} textAnchor="middle" fontSize={18} fontWeight={700} fill="var(--b-ink)">
                      {l}
                    </text>
                  )
                })
              : null}
            {labels && mode === 'turn' ? (
              <Labels items={labelsOf(kind, dims).filter((l) => !pick || l.type !== 'part')} toScreen={toScreen} centre={toScreen(centre)} w={w} h={h} />
            ) : null}
          </svg>
        ) : null}
        {mode === 'turn' && w && h ? (
          picked ? (
            <PartCard info={picked} onClose={() => setPick(null)} />
          ) : (
            <p className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-md bg-b-field/85 px-3 py-2 text-sm text-b-ink/70">
              <MousePointerClick className="size-4 text-b-hi" />
              {solid.kind === 'sphere' ? 'Tap the sphere to learn about its surface' : 'Tap a corner, an edge or a face to learn about it'}
            </p>
          )
        ) : null}
      </div>
      </Area>

      <Sidebar title="3D settings">
        {switcher}
        <Panel title="Solid">
        <div className="grid grid-cols-4 gap-1.5">
          {SOLIDS.map((s) => (
            <button
              key={s.kind}
              type="button"
              aria-pressed={s.kind === kind}
              onClick={() => choose(s.kind)}
              className={cn(
                'rounded-md border border-b-ink/10 px-1.5 py-2 text-[0.8125rem] font-semibold leading-tight text-b-ink/75 hover:bg-b-ink/10',
                s.kind === kind && 'border-transparent text-[#1a1a1a]',
              )}
              style={s.kind === kind ? { background: s.colour } : undefined}
            >
              {s.name}
            </button>
          ))}
        </div>
        </Panel>

        <Panel title="Size">
        <div className="flex flex-wrap gap-2">
          {DIM_FIELDS[kind].map((f) => (
            <label key={f.key} className="flex items-center gap-2 rounded-md bg-b-shade/25 px-3 py-1.5 text-sm text-b-ink/70">
              {f.label}
              <input
                type="number"
                min={1}
                max={20}
                step={0.5}
                value={dims[f.key]}
                onChange={(e) => {
                  const v = Math.min(20, Math.max(1, Number(e.target.value) || 1))
                  setDims((d) => (kind === 'cube' || kind === 'sphere' ? { a: v, b: v, c: v } : { ...d, [f.key]: v }))
                }}
                className="w-14 rounded-md bg-transparent text-right font-mono text-base text-b-ink focus:outline-none"
              />
              cm
            </label>
          ))}
        </div>
        </Panel>

        {mode === 'turn' ? (
          <Panel title="Show">
            <div className="flex flex-wrap gap-2">
              {!solid.curved ? (
                <Toggle on={hidden} onChange={setHidden}>
                  Hidden edges
                </Toggle>
              ) : null}
              {solid.letters.length ? (
                <Toggle on={letters} onChange={setLetters}>
                  Corner letters
                </Toggle>
              ) : null}
              <Toggle on={labels} onChange={setLabels}>
                Labels
              </Toggle>
            </div>
            <dl className="grid grid-cols-3 gap-2 text-center">
              <Fact label="Faces" value={facts.faces} />
              <Fact label="Edges" value={facts.edges} />
              <Fact label="Vertices" value={facts.vertices} />
            </dl>
            {facts.euler ? (
              <p className="text-sm text-b-ink/60">
                Euler’s rule, faces + vertices − edges: <b className="text-b-ink">{facts.euler}</b>
              </p>
            ) : null}
          </Panel>
        ) : null}

        {mode === 'apart' ? (
          <Panel title="Take apart">
          <Slider label="Take it apart" value={apart} onChange={setApart} min={0} max={1.4} step={0.01} show={apart === 0 ? 'Together' : 'Apart'} />
          </Panel>
        ) : null}

        {mode === 'slice' ? (
          <>
          <Panel title="The cut">
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setTilt(p.tilt)
                    setTurn(p.turn)
                    setAt(0.5)
                  }}
                  className={cn(
                    'rounded-full border border-b-ink/15 px-3 py-1 text-sm text-b-ink/75 hover:bg-b-ink/10',
                    Math.abs(tilt - p.tilt) < 0.1 && Math.abs(turn - p.turn) < 0.1 && 'border-b-hi text-b-hi',
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <Slider label="Tilt of the cut" value={tilt} onChange={setTilt} min={0} max={90} step={1} show={`${Math.round(tilt)}°`} />
            <Slider label="Turn of the cut" value={turn} onChange={setTurn} min={0} max={180} step={1} show={`${Math.round(turn)}°`} />
            <Slider label="Where it cuts" value={at} onChange={setAt} min={0} max={1} step={0.01} show={`${Math.round(at * 100)}%`} />
            <Slider label="Lift the top piece" value={gap} onChange={setGap} min={0} max={1} step={0.01} show={gap ? 'Lifted' : 'Closed'} />
          </Panel>
          <Panel title="What the cut shows">
            <SectionCard info={info} />
          </Panel>
          </>
        ) : null}

        {mode === 'net' ? (
          <Panel title="Net">
          <p className="text-sm leading-relaxed text-b-ink/65">
            The net is the flat shape you cut out and fold to make this {meta.name.toLowerCase()}. Its area is the surface
            area: <b className="text-b-ink">{f1(facts.area.value)} cm²</b>.
          </p>
          </Panel>
        ) : null}

        <Panel title="Surface area and volume">
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-b-ink/60">
            Surface area <b className="float-right text-b-ink">{f1(facts.area.value)} cm²</b>
          </p>
          <p className="font-mono text-xs leading-relaxed text-b-ink/50">{facts.area.working}</p>
          <p className="text-b-ink/60">
            Volume <b className="float-right text-b-ink">{f1(facts.volume.value)} cm³</b>
          </p>
          <p className="font-mono text-xs leading-relaxed text-b-ink/50">{facts.volume.working}</p>
        </div>
        </Panel>
      </Sidebar>
    </div>
  )
}

/* ---------- Labels ---------- */

type Pt = { x: number; y: number }

/** A name tag: dark pill, sized to its text. */
function Tag({ x, y, text, tone, w }: { x: number; y: number; text: string; tone: 'measure' | 'part'; w: number }) {
  const tw = text.length * 7.4 + 18
  const cx = Math.min(w - tw / 2 - 6, Math.max(tw / 2 + 6, x))
  return (
    <g>
      <rect
        x={cx - tw / 2}
        y={y - 13}
        width={tw}
        height={26}
        rx={6}
        fill="var(--b-field)"
        fillOpacity={0.92}
        stroke={tone === 'measure' ? 'var(--b-hi)' : 'rgb(var(--b-ink-rgb) / 0.35)'}
        strokeWidth={1}
      />
      <text x={cx} y={y + 5} textAnchor="middle" fontSize={13.5} fontWeight={600} fill={tone === 'measure' ? 'var(--b-hint)' : 'var(--b-ink)'}>
        {text}
      </text>
    </g>
  )
}

/**
 * Labels drawn over the solid: measurements as dimension lines with their
 * length, parts as tags with a pointer. Recomputed every frame, so they
 * follow the solid as it turns.
 */
function Labels({
  items,
  toScreen,
  centre,
  w,
  h,
}: {
  items: SolidLabel[]
  toScreen: (p: V3) => Pt & { z: number }
  centre: Pt
  w: number
  h: number
}) {
  // Places already labelled, so two labels don't land on the same spot.
  const taken: Pt[] = []
  const crowded = (m: Pt) => taken.some((t) => Math.hypot(t.x - m.x, t.y - m.y) < 70)
  return (
    <g className="pointer-events-none">
      {items.map((l, i) => {
        if (l.type === 'measure') {
          // Of the places this measure could go, the one furthest out on
          // screen sits on the outline, where a dimension line belongs; an
          // inside measure (radius, height) goes to the front instead.
          const score = (e: [V3, V3]) => {
            const m = toScreen(edgeMiddle(e))
            const ends = [toScreen(e[0]), toScreen(e[1])]
            return Math.hypot(m.x - centre.x, m.y - centre.y) + m.z * 0.01 - (crowded(m) || ends.some(crowded) ? 10_000 : 0)
          }
          const edge = l.edges.reduce((best, e) => (score(e) > score(best) ? e : best))
          const p = toScreen(edge[0])
          const q = toScreen(edge[1])
          taken.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })
          let nx = -(q.y - p.y)
          let ny = q.x - p.x
          const nl = Math.hypot(nx, ny) || 1
          nx /= nl
          ny /= nl
          const mx = (p.x + q.x) / 2
          const my = (p.y + q.y) / 2
          // Push outside lines away from the solid, like a dimension line.
          if ((mx - centre.x) * nx + (my - centre.y) * ny < 0) {
            nx = -nx
            ny = -ny
          }
          const off = l.inside ? 0 : 16
          const a = { x: p.x + nx * off, y: p.y + ny * off }
          const b = { x: q.x + nx * off, y: q.y + ny * off }
          const tick = 7
          return (
            <g key={i}>
              {l.inside ? null : (
                <>
                  <line x1={p.x} y1={p.y} x2={a.x + nx * 4} y2={a.y + ny * 4} stroke="var(--b-hi)" strokeOpacity={0.5} strokeWidth={1} />
                  <line x1={q.x} y1={q.y} x2={b.x + nx * 4} y2={b.y + ny * 4} stroke="var(--b-hi)" strokeOpacity={0.5} strokeWidth={1} />
                </>
              )}
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--b-hi)" strokeWidth={2} strokeDasharray={l.inside ? '6 4' : undefined} />
              {l.inside ? null : (
                <>
                  <line x1={a.x - nx * tick} y1={a.y - ny * tick} x2={a.x + nx * tick} y2={a.y + ny * tick} stroke="var(--b-hi)" strokeWidth={2} />
                  <line x1={b.x - nx * tick} y1={b.y - ny * tick} x2={b.x + nx * tick} y2={b.y + ny * tick} stroke="var(--b-hi)" strokeWidth={2} />
                </>
              )}
              <Tag x={mx + nx * (off + 20)} y={Math.min(h - 16, Math.max(16, my + ny * (off + 20)))} text={l.text} tone="measure" w={w} />
            </g>
          )
        }
        // The nearest of the places this part could point to: in front, not hidden.
        const near = (q: Pt & { z: number }) => q.z - (crowded(q) ? 10_000 : 0)
        const a = l.at.map(toScreen).reduce((best, q) => (near(q) > near(best) ? q : best))
        taken.push(a)
        let dx = a.x - centre.x
        let dy = a.y - centre.y
        const dl = Math.hypot(dx, dy)
        if (dl < 6) {
          dx = -0.6
          dy = -0.8
        } else {
          dx /= dl
          dy /= dl
        }
        const reach = 64
        const t = { x: a.x + dx * reach, y: Math.min(h - 16, Math.max(16, a.y + dy * reach)) }
        return (
          <g key={i}>
            <line x1={a.x} y1={a.y} x2={t.x} y2={t.y} stroke="white" strokeOpacity={0.7} strokeWidth={1.5} />
            <circle cx={a.x} cy={a.y} r={4} fill="var(--b-ink)" stroke="var(--b-field)" strokeWidth={1.5} />
            <Tag x={t.x} y={t.y} text={l.text} tone="part" w={w} />
          </g>
        )
      })}
    </g>
  )
}

/* ---------- Pieces ---------- */

function Toggle({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      className={cn(
        'rounded-full border px-3 py-1.5 text-sm font-semibold',
        on ? 'border-b-hi bg-b-hi/12 text-b-hi' : 'border-b-ink/15 text-b-ink/60 hover:text-b-ink',
      )}
    >
      {children}
    </button>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md bg-b-shade/25 px-2 py-2">
      <dt className="text-xs text-b-ink/50">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold leading-tight text-b-ink">{value}</dd>
    </div>
  )
}

function Slider({
  label,
  value,
  onChange,
  min,
  max,
  step,
  show,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min: number
  max: number
  step: number
  show: string
}) {
  return (
    <label className="flex flex-col gap-1 text-sm text-b-ink/70">
      <span className="flex justify-between">
        {label}
        <b className="font-mono text-b-ink">{show}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-7 accent-b-hi"
      />
    </label>
  )
}

/** The cut face drawn flat, with its sides, angles and area. */
function SectionCard({ info }: { info: ReturnType<typeof describeSection> }) {
  if (!info) {
    return <p className="rounded-md border border-b-ink/10 p-3 text-sm text-b-ink/55">The cut misses the solid. Move it with “Where it cuts”.</p>
  }
  const pts = info.corners.length ? info.corners : []
  const W = 300
  const H = 170
  let shape: React.ReactNode = null
  if (pts.length) {
    const xs = pts.map((p) => p[0])
    const ys = pts.map((p) => p[1])
    const s = Math.min((W - 70) / (Math.max(...xs) - Math.min(...xs) || 1), (H - 50) / (Math.max(...ys) - Math.min(...ys) || 1))
    const ox = W / 2 - ((Math.max(...xs) + Math.min(...xs)) / 2) * s
    const oy = H / 2 + ((Math.max(...ys) + Math.min(...ys)) / 2) * s
    const P = pts.map(([x, y]) => [ox + x * s, oy - y * s] as V2)
    const cx = P.reduce((a, p) => a + p[0], 0) / P.length
    const cyy = P.reduce((a, p) => a + p[1], 0) / P.length
    shape = (
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" aria-hidden="true">
        <polygon points={P.map((p) => p.join(',')).join(' ')} fill="rgb(253 224 71 / 0.25)" stroke="var(--b-hi)" strokeWidth={2.5} strokeLinejoin="round" />
        {P.map((p, i) => {
          const q = P[(i + 1) % P.length]
          const mx = (p[0] + q[0]) / 2
          const my = (p[1] + q[1]) / 2
          const away = Math.hypot(mx - cx, my - cyy) || 1
          return (
            <text key={`s${i}`} x={mx + ((mx - cx) / away) * 16} y={my + ((my - cyy) / away) * 16 + 4} textAnchor="middle" fontSize={12} fill="var(--b-ink)">
              {f1(info.sides[i])}
            </text>
          )
        })}
        {P.length <= 6
          ? P.map((p, i) => {
              const away = Math.hypot(p[0] - cx, p[1] - cyy) || 1
              return (
                <text key={`a${i}`} x={p[0] - ((p[0] - cx) / away) * 20} y={p[1] - ((p[1] - cyy) / away) * 20 + 4} textAnchor="middle" fontSize={11} fill="var(--b-hint)">
                  {Math.round(info.angles[i])}°
                </text>
              )
            })
          : null}
      </svg>
    )
  }
  return (
    <div className="rounded-md border border-b-hi/40 bg-b-hi/[0.06] p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-b-hi">Cross-section</p>
      <p className="mt-1 font-display text-2xl text-b-ink">{info.name}</p>
      {shape}
      <dl className="mt-1 grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-b-ink/50">Area</dt>
          <dd className="font-semibold text-b-ink">{f1(info.area)} cm²</dd>
        </div>
        <div>
          <dt className="text-b-ink/50">Perimeter</dt>
          <dd className="font-semibold text-b-ink">{f1(info.perimeter)} cm</dd>
        </div>
        {!info.curved && info.angles.length ? (
          <div className="col-span-2">
            <dt className="text-b-ink/50">Angles add up to</dt>
            <dd className="font-semibold text-b-ink">
              {Math.round(info.angles.reduce((a, b) => a + b, 0))}° = ({info.angles.length} − 2) × 180°
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  )
}

/** The flat net, scaled to fit, with each piece's size. */
function NetView({ pieces, colour, w, h }: { pieces: NetPiece[] | null; colour: string; w: number; h: number }) {
  if (!pieces || !w || !h) {
    return <div className="grid h-full place-items-center text-lg text-b-ink/50">A sphere has no flat net: it can’t be unfolded without stretching.</div>
  }
  const pts: V2[] = pieces.flatMap((p): V2[] =>
    p.kind === 'poly'
      ? p.pts
      : [
          [p.c[0] - p.r, p.c[1] - p.r],
          [p.c[0] + p.r, p.c[1] + p.r],
        ],
  )
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const s = Math.min((w - 80) / (Math.max(...xs) - minX || 1), (h - 80) / (Math.max(...ys) - minY || 1))
  const ox = (w - (Math.max(...xs) - minX) * s) / 2 - minX * s
  const oy = (h - (Math.max(...ys) - minY) * s) / 2 - minY * s
  const X = (x: number) => ox + x * s
  const Y = (y: number) => oy + y * s
  return (
    <svg width={w} height={h} className="absolute inset-0" role="img" aria-label="The net of the solid">
      {pieces.map((p, i) => {
        let el: React.ReactNode
        let c: V2
        if (p.kind === 'poly') {
          el = <polygon points={p.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} />
          c = [p.pts.reduce((a, q) => a + q[0], 0) / p.pts.length, p.pts.reduce((a, q) => a + q[1], 0) / p.pts.length]
        } else if (p.kind === 'circle') {
          el = <circle cx={X(p.c[0])} cy={Y(p.c[1])} r={p.r * s} />
          c = p.c
        } else {
          const a: V2 = [p.c[0] + p.r * Math.cos(p.from), p.c[1] + p.r * Math.sin(p.from)]
          const b: V2 = [p.c[0] + p.r * Math.cos(p.to), p.c[1] + p.r * Math.sin(p.to)]
          const large = p.to - p.from > Math.PI ? 1 : 0
          el = <path d={`M${X(p.c[0])} ${Y(p.c[1])}L${X(a[0])} ${Y(a[1])}A${p.r * s} ${p.r * s} 0 ${large} 1 ${X(b[0])} ${Y(b[1])}Z`} />
          c = [p.c[0], p.c[1] + p.r * 0.6]
        }
        return (
          <g key={i} fill={colour} fillOpacity={0.22} stroke={colour} strokeWidth={2.5} strokeLinejoin="round">
            {el}
            {p.label ? (
              <text x={X(c[0])} y={Y(c[1]) + 5} textAnchor="middle" fontSize={15} fontWeight={600} fill="var(--b-ink)" fillOpacity={0.9} stroke="none">
                {p.label}
              </text>
            ) : null}
          </g>
        )
      })}
    </svg>
  )
}

/* ---------- Tapping parts ---------- */

/** Distance from a point to a line segment, on screen. */
function segmentDistance(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Is a point inside a polygon on screen (even-odd rule)? */
function inside(p: Pt, poly: Pt[]) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

const YELLOW = 'var(--b-hi)'

/** The tapped part, picked out in yellow on the solid. */
function PickMarks({
  pick,
  solid,
  outward,
  front,
  toScreen,
}: {
  pick: Pick
  solid: ReturnType<typeof buildSolid>
  outward: V3[][]
  front: boolean[]
  toScreen: (p: V3) => Pt & { z: number }
}) {
  const path = (pts: Pt[]) => `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z`
  const seenEdge = (a: number, b: number) => solid.faces.some((f, fi) => front[fi] && f.includes(a) && f.includes(b))

  if (pick.type === 'face') {
    const group = partOfFace(solid.kind, pick.index)
    const ids = solid.faces.map((_, i) => i).filter((i) => partOfFace(solid.kind, i) === group)
    return (
      <g className="pointer-events-none">
        {ids.map((i) =>
          front[i] ? (
            <path key={i} d={path(outward[i].map(toScreen))} fill={YELLOW} fillOpacity={0.38} stroke={solid.curved ? 'none' : YELLOW} strokeWidth={3} strokeLinejoin="round" />
          ) : solid.curved ? null : (
            <path key={i} d={path(outward[i].map(toScreen))} fill="none" stroke={YELLOW} strokeWidth={2.5} strokeDasharray="8 6" />
          ),
        )}
      </g>
    )
  }

  if (pick.type === 'edge') {
    const ring = rimOf(solid, pick.a)
    const segs: [number, number][] = ring ? ring.map((v, i) => [v, ring[(i + 1) % ring.length]]) : [[pick.a, pick.b]]
    return (
      <g className="pointer-events-none">
        {segs.map(([a, b], i) => {
          const p = toScreen(solid.vertices[a])
          const q = toScreen(solid.vertices[b])
          const seen = seenEdge(a, b)
          return (
            <line
              key={i}
              x1={p.x}
              y1={p.y}
              x2={q.x}
              y2={q.y}
              stroke={YELLOW}
              strokeWidth={seen ? 6 : 3}
              strokeLinecap="round"
              strokeDasharray={seen ? undefined : '8 6'}
            />
          )
        })}
      </g>
    )
  }

  const pts = pick.ids.map((i) => toScreen(solid.vertices[i]))
  return (
    <g className="pointer-events-none">
      {pts.length === 3 ? <path d={path(pts)} fill={YELLOW} fillOpacity={0.18} /> : null}
      {pts.length >= 2
        ? pts.slice(0, pts.length === 3 ? 3 : 1).map((p, i) => {
            const q = pts[(i + 1) % pts.length]
            return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={YELLOW} strokeWidth={3} strokeDasharray="10 6" />
          })
        : null}
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r={13} fill={YELLOW} stroke="#1a1a1a" strokeWidth={2} />
          <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize={14} fontWeight={800} fill="#1a1a1a">
            {pick.ids.length === 1 ? pointName(solid, pick.ids[0]).slice(0, 1) : i + 1}
          </text>
        </g>
      ))}
    </g>
  )
}
