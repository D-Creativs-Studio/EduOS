// The BoardOS engineering workshop: steel sections, turned parts and machine
// parts. Turn them in 3D in real materials, tap a surface to learn what it
// is, draw them in first- or third-angle orthographic projection with hidden
// lines and dimensions, and section them to see the properties worked out.
import { Cog, LoaderCircle, MousePointerClick, Pause, Play, RotateCcw, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Area, IconButton, NumField, Panel, PartCard, Segmented, Sidebar } from './board-ui'
import { MATERIALS, PARTS, SKETCH_DEF, buildPart, fixDims, nice, partDef, propertiesOf, sectionOf } from './mech'
import type { DimLine, Material, Mesh, PartDims, PartKind, RevolveSource, Section, SketchPart, SketchSource } from './mech'
import { readPartSketch } from './ink'
import type { V2, V3 } from './solids'
import { useSize } from './use-size'
import { VIEW_DIRS, drawView, edgesOf, faceEdges, insideLoop } from './views'
import type { Drawn, Edge } from './views'

type Mode = 'turn' | 'drawing' | 'section'
type Angle = 'first' | 'third'

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

const LIGHT = unit([-0.45, 0.75, 0.9])
const FILL = unit([0.55, -0.35, 0.6])
const HALF = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1])

/** Metal-looking shade: soft light, a fill light from below and a highlight. */
function lit(hex: string, n: V3, mat: Material) {
  const v = parseInt(hex.slice(1), 16)
  const rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255]
  const k = 0.2 + 0.64 * Math.max(0, dot(n, LIGHT)) + 0.16 * Math.max(0, dot(n, FILL))
  const spec = mat.spec * Math.max(0, dot(n, HALF)) ** mat.shine * 255
  const [r, g, b] = rgb.map((c) => Math.min(255, Math.round(c * k + spec)))
  return `rgb(${r} ${g} ${b})`
}

const INK = '#1b1b1b'
const DIM = '#1d4ed8'
const CENTRE = '#c2410c'
const PAPER = '#f5f4ef'

type Ai = { state: 'idle' } | { state: 'reading' } | { state: 'done'; about: string } | { state: 'failed'; message: string }

export function MechTool({
  incoming,
  incomingSketch,
  active = true,
  switcher,
}: {
  incoming?: RevolveSource | null
  /** A part sketched on the Draw board, to make 3D. */
  incomingSketch?: SketchSource | null
  active?: boolean
  switcher?: ReactNode
}) {
  const [kind, setKind] = useState<PartKind>(() => (incomingSketch ? 'sketch' : incoming ? 'revolve' : 'ibeam'))
  const [dims, setDims] = useState<PartDims>(PARTS[0].defaults)
  const [rev, setRev] = useState<RevolveSource | null>(incoming ?? null)
  const [seen, setSeen] = useState<number | null>(() => incoming?.id ?? null)
  const [mode, setMode] = useState<Mode>('turn')
  const [rot, setRot] = useState({ yaw: 0.75, pitch: 0.45 })
  const [spin, setSpin] = useState(true)
  const [matKey, setMatKey] = useState('steel')
  const [angle, setAngle] = useState<Angle>('first')
  const [show, setShow] = useState({ hidden: true, centre: true, dims: true, projectors: true })
  const [pick, setPick] = useState<string | null>(null)
  const [sketch, setSketch] = useState<SketchPart | null>(() => (incomingSketch ? { source: incomingSketch, op: incomingSketch.axis ? 'revolve' : 'extrude', name: 'Sketched part' } : null))
  const [seenSketch, setSeenSketch] = useState<number | null>(null)
  const [ai, setAi] = useState<Ai>({ state: 'idle' })
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number; moved: boolean } | null>(null)
  const [ref, { w, h }] = useSize<HTMLDivElement>()

  // A curve spun from the graph arrives here, once.
  if (incoming && incoming.id !== seen) {
    setSeen(incoming.id)
    setRev(incoming)
    setKind('revolve')
    setDims({})
    setMode('turn')
    setSpin(true)
    setPick(null)
    setRot({ yaw: 0.45, pitch: 0.35 })
  }

  // A part sketched on the Draw board arrives here, once.
  if (incomingSketch && incomingSketch.id !== seenSketch) {
    setSeenSketch(incomingSketch.id)
    setSketch({ source: incomingSketch, op: incomingSketch.axis ? 'revolve' : 'extrude', name: 'Sketched part' })
    setKind('sketch')
    setDims(SKETCH_DEF.defaults)
    setMode('turn')
    setSpin(true)
    setPick(null)
    setRot({ yaw: 0.6, pitch: 0.45 })
    setAi(incomingSketch.png ? { state: 'reading' } : { state: 'idle' })
  }

  // Ask the AI what the sketched part is, what to do with it and how big it is.
  const sketchId = sketch?.source.id
  const sketchPng = sketch?.source.png
  useEffect(() => {
    if (!sketchPng || sketchId === undefined) return
    let stale = false
    void readPartSketch(sketchPng).then((r) => {
      if (stale) return
      if ('error' in r) {
        setAi({ state: 'failed', message: r.error })
        return
      }
      setSketch((s) => (s && s.source.id === sketchId ? { ...s, op: r.operation, name: r.name || s.name } : s))
      setDims((d) => fixDims('sketch', { W: r.width ? Math.round(r.width) : d.W, L: r.depth ? Math.round(r.depth) : d.L }))
      setAi({ state: 'done', about: r.about })
    })
    return () => {
      stale = true
    }
  }, [sketchId, sketchPng])

  useEffect(() => {
    if (!spin || !active || mode !== 'turn') return
    let frame = 0
    let last = performance.now()
    const step = (t: number) => {
      const dt = t - last
      last = t
      if (!drag.current) setRot((r) => ({ ...r, yaw: r.yaw + dt * 0.0004 }))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [spin, active, mode])

  const def = partDef(kind)
  const sk = kind === 'sketch' ? sketch : null
  const mat = MATERIALS.find((m) => m.key === matKey) ?? MATERIALS[0]
  const units = kind === 'revolve' ? 'units' : 'mm'
  const mesh = useMemo(() => buildPart(kind, dims, rev, sk), [kind, dims, rev, sk])
  const edges = useMemo(() => (mesh ? edgesOf(mesh) : []), [mesh])
  const perFace = useMemo(() => (mesh ? faceEdges(mesh, edges) : []), [mesh, edges])
  const props = useMemo(() => propertiesOf(kind, dims, mat, rev, sk), [kind, dims, mat, rev, sk])
  const section = useMemo(() => (mode === 'section' ? sectionOf(kind, dims, rev, sk) : null), [mode, kind, dims, rev, sk])
  const views = useMemo(() => (mode === 'drawing' && mesh ? orthoViews(mesh, edges, angle) : null), [mode, mesh, edges, angle])

  function choose(next: PartKind) {
    setKind(next)
    setPick(null)
    if (next === 'sketch') setDims(SKETCH_DEF.defaults)
    else if (next !== 'revolve') setDims(PARTS.find((p) => p.kind === next)!.defaults)
  }

  /* ---------- 3D ---------- */
  const radius = mesh ? Math.max(...mesh.vertices.map((p) => Math.hypot(p[0], p[1], p[2]))) || 1 : 1
  const k = (Math.min(w, h) * 0.4) / radius
  const dist = radius * 6
  const cy = Math.cos(rot.yaw)
  const sy = Math.sin(rot.yaw)
  const cp = Math.cos(rot.pitch)
  const sp = Math.sin(rot.pitch)
  const turnV = (p: V3): V3 => {
    const x1 = p[0] * cy + p[2] * sy
    const z1 = -p[0] * sy + p[2] * cy
    return [x1, p[1] * cp - z1 * sp, p[1] * sp + z1 * cp]
  }
  const midX = pick && w > 900 ? w / 2 + 200 : w / 2

  const scene = useMemo(() => {
    if (!mesh || mode !== 'turn' || !w || !h) return null
    const tv = mesh.vertices.map(turnV)
    const scr = tv.map((r) => {
      const persp = dist / (dist - r[2])
      return [midX + r[0] * k * persp, h / 2 - r[1] * k * persp] as V2
    })
    const front = mesh.faces.map((f) => {
      const n = turnV(f.n)
      const c = tv[f.loop[0]]
      return n[0] * -c[0] + n[1] * -c[1] + n[2] * (dist - c[2]) > 0
    })
    const list = mesh.faces
      .map((f, i) => ({ f, i, z: f.loop.reduce((s, v) => s + tv[v][2], 0) / f.loop.length }))
      .filter((x) => front[x.i])
      .sort((a, b) => a.z - b.z)
    const loopPath = (loop: number[]) => `M${loop.map((v) => `${scr[v][0].toFixed(1)} ${scr[v][1].toFixed(1)}`).join('L')}Z`
    return {
      scr,
      drawn: list.map(({ f, i }) => {
        const n = turnV(f.n)
        const fill = f.tag === pick ? lit('#facc15', n, mat) : lit(mat.colour, n, mat)
        const lines = perFace[i]
          .filter((e) => e.sharp || e.other < 0 || !front[e.other])
          .map((e) => `M${scr[e.a][0].toFixed(1)} ${scr[e.a][1].toFixed(1)}L${scr[e.b][0].toFixed(1)} ${scr[e.b][1].toFixed(1)}`)
          .join('')
        return { i, tag: f.tag, d: [f.loop, ...(f.holes ?? [])].map(loopPath).join(''), fill, lines }
      }),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesh, perFace, mode, w, h, rot, pick, mat, midX])

  function down(e: ReactPointerEvent<SVGSVGElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, yaw: rot.yaw, pitch: rot.pitch, moved: false }
  }
  function move(e: ReactPointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (!d) return
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return
    d.moved = true
    setRot({ yaw: d.yaw + (e.clientX - d.x) * 0.01, pitch: Math.max(-1.45, Math.min(1.45, d.pitch + (e.clientY - d.y) * 0.01)) })
  }
  function up(e: ReactPointerEvent<SVGSVGElement>) {
    const d = drag.current
    drag.current = null
    if (!d || d.moved || !scene || !mesh) return
    const box = e.currentTarget.getBoundingClientRect()
    const p: V2 = [e.clientX - box.left, e.clientY - box.top]
    for (let j = scene.drawn.length - 1; j >= 0; j--) {
      const f = mesh.faces[scene.drawn[j].i]
      const loops = [f.loop, ...(f.holes ?? [])].map((l) => l.map((v) => scene.scr[v]))
      if (insideLoop(p, loops[0]) && !loops.slice(1).some((l) => insideLoop(p, l))) {
        if (f.tag !== 'axis') {
          setPick(f.tag)
          setSpin(false)
        }
        return
      }
    }
    setPick(null)
  }

  const picked = pick && mesh?.info[pick] ? mesh.info[pick] : null
  const title = mode === 'turn' ? 'drag to turn, tap a surface' : mode === 'drawing' ? `orthographic drawing, ${angle} angle` : section?.title ?? 'section'

  return (
    <div className="flex h-full min-h-0 gap-1 max-lg:flex-col">
      <Area
        className="flex-1"
        icon={<Cog className="size-4" />}
        title={`${kind === 'revolve' && rev ? `${rev.label} spun round the x-axis` : kind === 'sketch' && sk ? sk.name : def.name} · ${title}`}
        tools={
          <>
            {mode === 'turn' ? (
              <>
                <IconButton label={spin ? 'Stop turning' : 'Turn by itself'} active={spin} onClick={() => setSpin((v) => !v)}>
                  {spin ? <Pause className="size-4.5" /> : <Play className="size-4.5" />}
                </IconButton>
                <IconButton label="Reset view" onClick={() => setRot({ yaw: 0.75, pitch: 0.45 })}>
                  <RotateCcw className="size-4.5" />
                </IconButton>
                <span className="mx-1 h-6 w-px bg-white/10" />
              </>
            ) : null}
            <Segmented
              label="How to show the part"
              value={mode}
              onChange={(m) => {
                setMode(m)
                setPick(null)
              }}
              options={[
                ['turn', '3D'],
                ['drawing', 'Drawing'],
                ['section', 'Section'],
              ]}
            />
          </>
        }
      >
        <div ref={ref} className="absolute inset-0 overflow-hidden">
          {!mesh ? (
            <p className="grid h-full place-items-center p-6 text-center text-white/60">
              {kind === 'sketch'
                ? 'Draw the outline of a part in Draw, then choose “Make a 3D part”.'
                : 'Plot a curve in Graph, then choose “Spin it round the x-axis”.'}
            </p>
          ) : mode === 'turn' && scene ? (
            <>
              <svg
                width={w}
                height={h}
                className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={() => (drag.current = null)}
                role="img"
                aria-label={`${def.name} in ${mat.name.toLowerCase()}. Drag to turn it, tap a surface to learn what it is.`}
              >
                {scene.drawn.map((f) => (
                  <g key={f.i}>
                    <path d={f.d} fill={f.fill} fillRule="evenodd" stroke={f.fill} strokeWidth={0.6} strokeLinejoin="round" />
                    {f.lines ? <path d={f.lines} stroke="rgb(0 0 0 / 0.78)" strokeWidth={1.4} strokeLinecap="round" fill="none" /> : null}
                  </g>
                ))}
              </svg>
              {picked ? (
                <PartCard info={{ title: picked.name, what: picked.what, lines: picked.lines }} onClose={() => setPick(null)} />
              ) : (
                <p className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-2 rounded-md bg-[#1e1e1e]/85 px-3 py-2 text-sm text-white/70">
                  <MousePointerClick className="size-4 text-[#facc15]" />
                  Tap a surface to learn what it is
                </p>
              )}
            </>
          ) : mode === 'drawing' && views && w && h ? (
            <DrawingSheet views={views} w={w} h={h} angle={angle} show={show} name={partName(kind, dims, rev, sk)} material={mat.name} units={units} round={!!mesh.axes.length && mesh.axes[0].dir[0] === 1} />
          ) : mode === 'section' && w && h ? (
            section ? <SectionSheet section={section} w={w} h={h} units={units} show={show} /> : null
          ) : null}
        </div>
      </Area>

      <Sidebar title="Engineering">
        {switcher}
        <Panel title="Part">
          {(['Steel sections', 'Turned parts', 'Machine parts'] as const).map((group) => (
            <div key={group}>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-white/45">{group}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {PARTS.filter((p) => p.group === group).map((p) => (
                  <PartButton key={p.kind} on={p.kind === kind} onClick={() => choose(p.kind)}>
                    {p.name}
                  </PartButton>
                ))}
              </div>
            </div>
          ))}
          {sketch ? (
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-white/45">From the board</p>
              <PartButton on={kind === 'sketch'} onClick={() => choose('sketch')}>
                {sketch.name}
              </PartButton>
            </div>
          ) : null}
          {rev ? (
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-white/45">From the graph</p>
              <PartButton on={kind === 'revolve'} onClick={() => choose('revolve')}>
                {rev.label} spun round
              </PartButton>
            </div>
          ) : null}
          <p className="text-sm leading-relaxed text-white/60">{def.blurb}</p>
        </Panel>

        {kind === 'sketch' && sk ? (
          <Panel title="Your sketch">
            {ai.state === 'reading' ? (
              <p className="flex items-center gap-2 text-sm text-white/70">
                <LoaderCircle className="size-4 animate-spin text-[#facc15]" /> The AI is looking at your sketch…
              </p>
            ) : ai.state === 'done' ? (
              <div className="rounded-md bg-[#facc15]/10 px-3 py-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-[#fde047]">
                  <Sparkles className="size-4" /> {sk.name}
                </p>
                {ai.about ? <p className="mt-1 text-sm leading-relaxed text-white/75">{ai.about}</p> : null}
              </div>
            ) : ai.state === 'failed' ? (
              <p className="text-sm text-white/55">{ai.message}</p>
            ) : null}
            <Segmented
              label="How to make it 3D"
              value={sk.op}
              onChange={(op) => setSketch((s) => (s ? { ...s, op } : s))}
              options={[
                ['extrude', 'Extrude'],
                ['revolve', 'Revolve'],
              ]}
            />
            <p className="text-sm leading-relaxed text-white/60">
              {sk.op === 'extrude'
                ? 'Extrude: the outline is pushed straight out to the thickness below.'
                : sk.source.axis
                  ? 'Revolve: the outline is spun a full turn round the centre line you drew.'
                  : 'Revolve: the outline is spun a full turn round its bottom edge. Draw a long straight centre line to choose another axis.'}
            </p>
            <p className="text-sm leading-relaxed text-white/60">
              BoardOS straightened your lines, squared the corners, lined up the steps{sk.source.holes.length ? ' and made the holes round' : ''}. See it in <b className="text-white/85">Section</b>.
            </p>
          </Panel>
        ) : null}

        {def.fields.length ? (
          <Panel title="Size (mm)">
            <div className="grid grid-cols-2 gap-1.5">
              {def.fields.filter((fl) => !(kind === 'sketch' && fl.key === 'L' && sk?.op === 'revolve')).map((fl) => (
                <NumField
                  key={`${kind}-${fl.key}`}
                  label={fl.label}
                  value={dims[fl.key]}
                  min={fl.min}
                  max={fl.max}
                  step={fl.step}
                  onCommit={(v) => setDims((d) => fixDims(kind, { ...d, [fl.key]: v }))}
                />
              ))}
            </div>
          </Panel>
        ) : null}

        {mode === 'drawing' ? (
          <Panel title="Drawing">
            <Segmented
              label="Projection"
              value={angle}
              onChange={setAngle}
              options={[
                ['first', 'First angle'],
                ['third', 'Third angle'],
              ]}
            />
            <p className="text-sm leading-relaxed text-white/60">
              {angle === 'first'
                ? 'First angle: the plan goes below the front view, and the view from the left goes on the right.'
                : 'Third angle: the plan goes above the front view, and the view from the right goes on the right.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Chip on={show.hidden} onClick={() => setShow((s) => ({ ...s, hidden: !s.hidden }))}>
                Hidden lines
              </Chip>
              <Chip on={show.centre} onClick={() => setShow((s) => ({ ...s, centre: !s.centre }))}>
                Centre lines
              </Chip>
              <Chip on={show.dims} onClick={() => setShow((s) => ({ ...s, dims: !s.dims }))}>
                Dimensions
              </Chip>
              <Chip on={show.projectors} onClick={() => setShow((s) => ({ ...s, projectors: !s.projectors }))}>
                Projection lines
              </Chip>
            </div>
          </Panel>
        ) : null}

        <Panel title="Material">
          <div className="grid grid-cols-3 gap-1.5">
            {MATERIALS.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={m.key === matKey}
                onClick={() => setMatKey(m.key)}
                className={cn(
                  'flex items-center gap-2 rounded-md border border-white/10 px-2 py-1.5 text-left text-[0.8125rem] font-semibold text-white/75 hover:bg-white/10',
                  m.key === matKey && 'border-[#facc15] text-white',
                )}
              >
                <span className="size-3.5 shrink-0 rounded-full" style={{ background: m.colour }} />
                {m.name}
              </button>
            ))}
          </div>
          <p className="text-sm text-white/55">
            Density ρ = <b className="text-white/85">{nice(mat.density)} kg/m³</b>
          </p>
        </Panel>

        {props.map((g) => (
          <Panel key={g.title} title={g.title}>
            <dl className="-my-1 divide-y divide-white/5">
              {g.lines.map((l, i) => (
                <div key={i} className="py-2">
                  <dt className="text-[0.8125rem] font-medium text-white/55">{l.label}</dt>
                  <dd className="text-base font-semibold text-white">{l.value}</dd>
                  {l.working ? <dd className="mt-0.5 font-mono text-xs leading-snug text-[#fde047]/85">{l.working}</dd> : null}
                </div>
              ))}
            </dl>
          </Panel>
        ))}
      </Sidebar>
    </div>
  )
}

function partName(kind: PartKind, d: PartDims, rev: RevolveSource | null, sk: SketchPart | null) {
  switch (kind) {
    case 'ibeam':
      return `I-beam ${d.D} × ${d.B} × ${d.L} long`
    case 'channel':
      return `Channel ${d.D} × ${d.B} × ${d.L} long`
    case 'angle':
      return `Angle ${d.A} × ${d.B} × ${d.t}, ${d.L} long`
    case 'tee':
      return `T-section ${d.B} × ${d.D} × ${d.L} long`
    case 'tube':
      return `Tube Ø${d.D} × Ø${d.d} × ${d.L}`
    case 'shaft':
      return `Stepped shaft Ø${d.D} / Ø${d.d}`
    case 'bush':
      return `Flanged bush Ø${d.F} / Ø${d.D}, bore Ø${d.d}`
    case 'nut':
      return `Hex nut, ${d.s} across flats`
    case 'gear':
      return `Spur gear m${d.m}, ${d.N} teeth`
    case 'revolve':
      return rev ? `${rev.label} spun round the x-axis` : 'Solid of revolution'
    case 'sketch':
      return sk ? `${sk.name}, ${sk.op === 'extrude' ? `${d.L} thick` : 'turned'}` : 'Sketched part'
  }
}

/* ---------- Small controls ---------- */

function PartButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'min-h-10 rounded-md border border-white/10 px-1.5 py-1.5 text-[0.8125rem] font-semibold leading-tight text-white/75 hover:bg-white/10',
        on && 'border-transparent bg-[#facc15] text-[#1a1a1a] hover:bg-[#fde047]',
      )}
    >
      {children}
    </button>
  )
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn('rounded-full border px-3 py-1.5 text-sm font-semibold', on ? 'border-[#facc15] text-[#facc15]' : 'border-white/15 text-white/60 hover:bg-white/10')}
    >
      {children}
    </button>
  )
}

/** A number box that only takes the value when you finish typing (Enter or leaving the box). */
/* ---------- Orthographic drawing ---------- */

interface Views {
  front: Drawn
  plan: Drawn
  side: Drawn
  iso: Drawn
  sideName: string
}

function orthoViews(mesh: Mesh, edges: Edge[], angle: Angle): Views {
  return {
    front: drawView(mesh, edges, VIEW_DIRS.front),
    plan: drawView(mesh, edges, VIEW_DIRS.plan),
    side: drawView(mesh, edges, angle === 'first' ? VIEW_DIRS.left : VIEW_DIRS.right),
    iso: drawView(mesh, edges, VIEW_DIRS.iso),
    sideName: angle === 'first' ? 'END VIEW (from the left)' : 'END VIEW (from the right)',
  }
}

type Pt = { x: number; y: number }

/** A dimension: extension lines, a line with arrows, and the size. */
function Dim({ a, b, off, text }: { a: Pt; b: Pt; off: number; text: string }) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const L = Math.hypot(dx, dy) || 1
  const ux = dx / L
  const uy = dy / L
  const nx = -uy
  const ny = ux
  const A = { x: a.x + nx * off, y: a.y + ny * off }
  const B = { x: b.x + nx * off, y: b.y + ny * off }
  const s = Math.sign(off) || -1
  const arrow = (p: Pt, dir: number) =>
    `${p.x},${p.y} ${p.x + dir * ux * 10 + nx * 3.2},${p.y + dir * uy * 10 + ny * 3.2} ${p.x + dir * ux * 10 - nx * 3.2},${p.y + dir * uy * 10 - ny * 3.2}`
  let deg = (Math.atan2(dy, dx) * 180) / Math.PI
  // Text reads from the bottom or the right, as on a drawing.
  if (deg >= 90) deg -= 180
  if (deg < -90) deg += 180
  const tx = (A.x + B.x) / 2 + nx * s * 11
  const ty = (A.y + B.y) / 2 + ny * s * 11
  return (
    <g>
      {off ? (
        <>
          <line x1={a.x + nx * s * 3} y1={a.y + ny * s * 3} x2={A.x + nx * s * 6} y2={A.y + ny * s * 6} stroke={DIM} strokeWidth={0.9} />
          <line x1={b.x + nx * s * 3} y1={b.y + ny * s * 3} x2={B.x + nx * s * 6} y2={B.y + ny * s * 6} stroke={DIM} strokeWidth={0.9} />
        </>
      ) : null}
      <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={DIM} strokeWidth={1} />
      <polygon points={arrow(A, 1)} fill={DIM} />
      <polygon points={arrow(B, -1)} fill={DIM} />
      <text
        x={tx}
        y={ty}
        transform={`rotate(${deg} ${tx} ${ty})`}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={13}
        fontWeight={600}
        fill={DIM}
        stroke={PAPER}
        strokeWidth={4}
        paintOrder="stroke"
      >
        {text}
      </text>
    </g>
  )
}

/** The projection symbol: a cone frustum in two views. Only the circles move between first and third angle. */
function AngleSymbol({ x, y, angle }: { x: number; y: number; angle: Angle }) {
  const trap = (ox: number) => `${ox},${y - 5} ${ox + 24},${y - 10} ${ox + 24},${y + 10} ${ox},${y + 5}`
  const circles = (cx: number) => (
    <>
      <circle cx={cx} cy={y} r={10} fill="none" stroke={INK} strokeWidth={1.3} />
      <circle cx={cx} cy={y} r={5} fill="none" stroke={INK} strokeWidth={1.3} />
    </>
  )
  return angle === 'first' ? (
    <g>
      <polygon points={trap(x)} fill="none" stroke={INK} strokeWidth={1.3} />
      {circles(x + 42)}
    </g>
  ) : (
    <g>
      {circles(x + 10)}
      <polygon points={trap(x + 28)} fill="none" stroke={INK} strokeWidth={1.3} />
    </g>
  )
}

function ViewLines({ d, map, show, hiddenToo = true }: { d: Drawn; map: (p: V2) => Pt; show: { hidden: boolean; centre: boolean }; hiddenToo?: boolean }) {
  const path = (segs: [V2, V2][]) =>
    segs
      .map(([p, q]) => {
        const a = map(p)
        const b = map(q)
        return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`
      })
      .join('')
  return (
    <g>
      {show.centre ? <path d={path(d.centre)} stroke={CENTRE} strokeWidth={1} strokeDasharray="18 4 3 4" fill="none" /> : null}
      {show.hidden && hiddenToo ? <path d={path(d.hidden)} stroke={INK} strokeWidth={1.1} strokeDasharray="6 4" fill="none" /> : null}
      <path d={path(d.visible)} stroke={INK} strokeWidth={2} strokeLinecap="round" fill="none" />
    </g>
  )
}

function DrawingSheet({
  views,
  w,
  h,
  angle,
  show,
  name,
  material,
  units,
  round,
}: {
  views: Views
  w: number
  h: number
  angle: Angle
  show: { hidden: boolean; centre: boolean; dims: boolean; projectors: boolean }
  name: string
  material: string
  units: string
  /** Turned about the x-axis: heights in the front view are diameters. */
  round: boolean
}) {
  const { front, plan, side, iso } = views
  const xR = front.box.x1 - front.box.x0 || 1
  const yR = front.box.y1 - front.box.y0 || 1
  const zR = plan.box.y1 - plan.box.y0 || 1
  const M = 64
  const G = 92
  const strip = 62
  const k = Math.max(0.01, Math.min((w - 2 * M - G) / (xR + zR), (h - 2 * M - G - strip) / (yR + zR)))
  const totalW = k * (xR + zR) + G
  const totalH = k * (yR + zR) + G
  const left = (w - totalW) / 2
  const top = (h - strip - totalH) / 2
  const col1 = left + k * xR + G
  const firstRowH = angle === 'first' ? k * yR : k * zR
  const row1 = top + firstRowH + G

  const frontAt = { x: left, y: angle === 'first' ? top : row1 }
  const planAt = { x: left, y: angle === 'first' ? row1 : top }
  const sideAt = { x: col1, y: frontAt.y }
  const isoCell = { x: col1, y: planAt.y, w: Math.max(80, w - col1 - M / 2), h: angle === 'first' ? Math.max(80, h - strip - planAt.y - 30) : k * zR + G * 0.6 }

  const mapper = (d: Drawn, at: Pt, kk = k) => (p: V2): Pt => ({ x: at.x + (p[0] - d.box.x0) * kk, y: at.y + (d.box.y1 - p[1]) * kk })
  const fm = mapper(front, frontAt)
  const pm = mapper(plan, planAt)
  const sm = mapper(side, sideAt)
  const isoW = iso.box.x1 - iso.box.x0 || 1
  const isoH = iso.box.y1 - iso.box.y0 || 1
  const kIso = Math.min(k, (isoCell.w * 0.86) / isoW, (isoCell.h * 0.8) / isoH)
  const isoAt = { x: isoCell.x + (isoCell.w - isoW * kIso) / 2, y: isoCell.y + (isoCell.h - isoH * kIso) / 2 }
  const im = mapper(iso, isoAt, kIso)

  const label = (text: string, x: number, y: number) => (
    <text x={x} y={y} textAnchor="middle" fontSize={12} fontWeight={700} letterSpacing={1.2} fill="#57534e">
      {text}
    </text>
  )
  const fx0 = fm([front.box.x0, front.box.y0])
  const fx1 = fm([front.box.x1, front.box.y1])
  const px0 = pm([plan.box.x0, plan.box.y0])
  const px1 = pm([plan.box.x1, plan.box.y1])
  const sx0 = sm([side.box.x0, side.box.y0])
  const sx1 = sm([side.box.x1, side.box.y1])
  const scaleNote = kIso < k * 0.98 ? 'ISOMETRIC VIEW (smaller)' : 'ISOMETRIC VIEW'
  const n = (v: number) => nice(v, 1)

  return (
    <svg width={w} height={h} className="absolute inset-0 select-none" role="img" aria-label={`Orthographic drawing of ${name}, ${angle} angle projection`}>
      <rect width={w} height={h} fill={PAPER} />
      <rect x={10} y={10} width={w - 20} height={h - 20} fill="none" stroke={INK} strokeWidth={1.5} />

      {show.projectors ? (
        <g stroke="#a8a29e" strokeWidth={0.7} strokeDasharray="2 3">
          {[fx0.x, fx1.x].map((x, i) => (
            <line key={`v${i}`} x1={x} x2={x} y1={angle === 'first' ? fx0.y + 4 : px0.y + 4} y2={angle === 'first' ? px1.y - 4 : fx1.y - 4} />
          ))}
          {[fx1.y, fx0.y].map((y, i) => (
            <line key={`h${i}`} y1={y} y2={y} x1={fx1.x + 4} x2={sx0.x - 4} />
          ))}
        </g>
      ) : null}

      <ViewLines d={front} map={fm} show={show} />
      <ViewLines d={plan} map={pm} show={show} />
      <ViewLines d={side} map={sm} show={show} />
      <ViewLines d={iso} map={im} show={{ ...show, hidden: false }} hiddenToo={false} />

      {show.dims ? (
        <g>
          <Dim a={{ x: fx0.x, y: fx1.y }} b={{ x: fx1.x, y: fx1.y }} off={-26} text={n(xR)} />
          <Dim a={{ x: fx0.x, y: fx0.y }} b={{ x: fx0.x, y: fx1.y }} off={-26} text={`${round ? 'Ø' : ''}${n(yR)}`} />
          <Dim a={{ x: px0.x, y: px0.y }} b={{ x: px0.x, y: px1.y }} off={-26} text={`${round ? 'Ø' : ''}${n(zR)}`} />
        </g>
      ) : null}

      {label('FRONT VIEW', (fx0.x + fx1.x) / 2, fx0.y + 24)}
      {label('PLAN', (px0.x + px1.x) / 2, px0.y + 24)}
      {label(views.sideName, (sx0.x + sx1.x) / 2, sx0.y + 24)}
      {label(scaleNote, isoAt.x + (isoW * kIso) / 2, isoAt.y + isoH * kIso + 24)}

      {/* Title block */}
      <g>
        <rect x={10} y={h - 10 - strip + 8} width={w - 20} height={strip - 8} fill="#ebe9e1" stroke={INK} strokeWidth={1.2} />
        {(() => {
          const y = h - 10 - (strip - 8) / 2
          const cells: [string, string][] = [
            ['PART', name],
            ['MATERIAL', material],
            ['UNITS', units],
            ['PROJECTION', angle === 'first' ? 'First angle' : 'Third angle'],
          ]
          const cw = (w - 20 - 120) / cells.length
          return (
            <>
              {cells.map(([k2, v], i) => (
                <g key={k2}>
                  {i ? <line x1={10 + i * cw} x2={10 + i * cw} y1={h - 10 - strip + 8} y2={h - 10} stroke={INK} strokeWidth={0.8} /> : null}
                  <text x={20 + i * cw} y={y - 7} fontSize={10} fontWeight={700} letterSpacing={1} fill="#78716c">
                    {k2}
                  </text>
                  <text x={20 + i * cw} y={y + 12} fontSize={14} fontWeight={600} fill={INK}>
                    {v}
                  </text>
                </g>
              ))}
              <line x1={w - 130} x2={w - 130} y1={h - 10 - strip + 8} y2={h - 10} stroke={INK} strokeWidth={0.8} />
              <AngleSymbol x={w - 118} y={y} angle={angle} />
            </>
          )
        })()}
      </g>
    </svg>
  )
}

/* ---------- Sectional view ---------- */

function SectionSheet({ section, w, h, units, show }: { section: Section; w: number; h: number; units: string; show: { centre: boolean; dims: boolean } }) {
  const pts = [...section.loops.flat(), ...(section.ghost ?? []).flat(), ...section.circles.flatMap((c) => [[c.c[0] - c.r, c.c[1] - c.r], [c.c[0] + c.r, c.c[1] + c.r]] as V2[]), ...section.centreLines.flat()]
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const y0 = Math.min(...ys)
  const y1 = Math.max(...ys)
  const ks = Math.min((w - 300) / (x1 - x0 || 1), (h - 220) / (y1 - y0 || 1))
  const cx = w / 2 - 20
  const cy = h / 2 + 10
  const map = (p: V2): Pt => ({ x: cx + (p[0] - (x0 + x1) / 2) * ks, y: cy - (p[1] - (y0 + y1) / 2) * ks })
  const loopPath = (l: V2[]) => `M${l.map((p) => map(p)).map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z`
  const dimOf = (d: DimLine) => {
    const a = map(d.a)
    const b = map(d.b)
    const extra = (d.offMm ?? 0) * ks
    return <Dim key={`${d.text}-${a.x}-${a.y}`} a={a} b={b} off={d.off + Math.sign(d.off || 1) * extra} text={d.text} />
  }
  const G = section.centroid ? map(section.centroid) : null
  const lo = map([x0, y0])
  const hi = map([x1, y1])
  return (
    <svg width={w} height={h} className="absolute inset-0 select-none" role="img" aria-label={section.title}>
      <defs>
        <pattern id="board-hatch" width={9} height={9} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={9} stroke={INK} strokeWidth={1.1} />
        </pattern>
      </defs>
      <rect width={w} height={h} fill={PAPER} />
      <rect x={10} y={10} width={w - 20} height={h - 20} fill="none" stroke={INK} strokeWidth={1.5} />
      <text x={w / 2} y={44} textAnchor="middle" fontSize={15} fontWeight={700} letterSpacing={1.2} fill="#44403c">
        {section.title.toUpperCase()}
      </text>

      {section.ghost ? (
        <g>
          {section.ghost.map((g, i) => (
            <path key={i} d={`M${g.map((p) => map(p)).map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`} fill="none" stroke="#2563eb" strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          ))}
          <text x={24} y={h - 44} fontSize={12} fill="#2563eb" fillOpacity={0.8}>
            Faint blue: your sketch as drawn. Black: the neat outline BoardOS made from it.
          </text>
        </g>
      ) : null}
      <path d={section.loops.map(loopPath).join('')} fill="url(#board-hatch)" fillRule="evenodd" stroke={INK} strokeWidth={2.2} strokeLinejoin="round" />
      {section.labels?.map((l, i) => {
        const m = map(l.at)
        return (
          <text key={`l${i}`} x={m.x} y={m.y + 4} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={DIM} stroke={PAPER} strokeWidth={4} paintOrder="stroke">
            {l.text}
          </text>
        )
      })}

      {show.centre
        ? section.centreLines.map(([p, q], i) => {
            const a = map(p)
            const b = map(q)
            return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={CENTRE} strokeWidth={1} strokeDasharray="18 4 3 4" />
          })
        : null}
      {section.circles.map((c, i) => {
        const m = map(c.c)
        return (
          <g key={i}>
            <circle cx={m.x} cy={m.y} r={c.r * ks} fill="none" stroke={CENTRE} strokeWidth={1.1} strokeDasharray="18 4 3 4" />
            {c.label ? (
              <text x={m.x + c.r * ks * 0.72 + 8} y={m.y - c.r * ks * 0.72 - 8} fontSize={13} fontWeight={600} fill={CENTRE} stroke={PAPER} strokeWidth={4} paintOrder="stroke">
                {c.label}
              </text>
            ) : null}
          </g>
        )
      })}

      {section.neutral && G ? (
        <g>
          <line x1={lo.x - 30} x2={hi.x + 30} y1={G.y} y2={G.y} stroke={CENTRE} strokeWidth={1.2} strokeDasharray="18 4 3 4" />
          <line y1={hi.y - 30} y2={lo.y + 30} x1={G.x} x2={G.x} stroke={CENTRE} strokeWidth={1.2} strokeDasharray="18 4 3 4" />
          <text x={hi.x + 36} y={G.y + 4} fontSize={13} fontWeight={700} fill={CENTRE}>
            X–X
          </text>
          <text x={G.x} y={lo.y + 46} textAnchor="middle" fontSize={13} fontWeight={700} fill={CENTRE}>
            Y–Y
          </text>
          <circle cx={G.x} cy={G.y} r={8} fill={PAPER} stroke={INK} strokeWidth={1.5} />
          <path d={`M${G.x} ${G.y}L${G.x + 8} ${G.y}A8 8 0 0 0 ${G.x} ${G.y - 8}Z M${G.x} ${G.y}L${G.x - 8} ${G.y}A8 8 0 0 0 ${G.x} ${G.y + 8}Z`} fill={INK} />
          <text x={G.x + 14} y={G.y - 12} fontSize={14} fontWeight={700} fill={INK} stroke={PAPER} strokeWidth={4} paintOrder="stroke">
            G, the centroid
          </text>
        </g>
      ) : null}

      {show.dims ? (
        <g>
          {section.dims.map(dimOf)}
          {section.centroid ? (
            <Dim a={map([x1, y0])} b={map([x1, section.centroid[1]])} off={92} text={`ȳ = ${nice(section.centroid[1], 1)}`} />
          ) : null}
        </g>
      ) : null}

      <text x={24} y={h - 24} fontSize={12} fill="#78716c">
        Hatching at 45° marks the cut surface. Sizes in {units}.
      </text>
    </svg>
  )
}
