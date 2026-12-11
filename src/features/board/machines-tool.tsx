// BoardOS machines: parts put together and running. A gear train whose
// involute teeth really mesh, and a four-stroke engine whose piston, rod,
// crank, cams and valves move in step, with the numbers worked out live.
// Tap any part to learn what it does and what it is doing right now.
import { Cog, Pause, Play, RotateCcw, StepBack, StepForward } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode, SVGProps } from 'react'
import { cn } from '@/lib/utils'
import { Area, IconButton, NumField, Panel, PartCard, Segmented, Sidebar } from './board-ui'
import { gearOutline, nice } from './mech'
import {
  FIRING_OFFSET,
  STROKES,
  crankTorque,
  cycleWork,
  cylinderPressure,
  cylinderVolume,
  engineSizes,
  fixEngine,
  fixTrain,
  gearTrainFacts,
  meshAngle,
  minRod,
  pinHeight,
  pistonDrop,
  pistonForce,
  pistonSpeed,
  rodAngle,
  strokeAt,
  valveLift,
  wrapDeg,
} from './machines'
import type { Engine, GearTrain } from './machines'
import { useSize } from './use-size'

type Machine = 'gears' | 'engine'
type Chart = 'strokes' | 'piston' | 'pressure' | 'torque' | 'pv'
type P = [number, number]
interface Line {
  label: string
  value: string
  working?: string
}
interface Info {
  title: string
  what: string
  lines: Line[]
  hint?: string
}
interface Box {
  x: number
  y: number
  w: number
  h: number
}
type Tap = (id: string, label: string) => SVGProps<SVGGElement>

const YELLOW = 'var(--b-hi)'
const C = {
  shell: '#3b4048',
  block: '#4d5563',
  cavity: '#131518',
  steel: '#a9b1bc',
  steelDark: '#6f7884',
  alu: '#c9ced6',
  rod: '#8a93a0',
  cover: '#2c3138',
  dark: '#0b0d10',
  plug: '#eef0f2',
}
const GEAR_COLOUR = { driver: '#9aa5b3', idler: '#69768a', driven: '#bf9459' } as const
const GEAR_NAME = { driver: 'Driver', idler: 'Idler', driven: 'Driven' } as const

const rad = (d: number) => (d * Math.PI) / 180
const num = (n: number, dp = 2) => nice(n, dp).replace('-', '−')
const toPath = (pts: P[]) => 'M' + pts.map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('L') + 'Z'
const circlePath = (x: number, y: number, r: number) => `M${x + r} ${y}a${r} ${r} 0 1 0 ${-2 * r} 0a${r} ${r} 0 1 0 ${2 * r} 0Z`
const NS = 'non-scaling-stroke'

export function MachinesTool({ active = true, switcher }: { active?: boolean; switcher?: ReactNode }) {
  const [machine, setMachine] = useState<Machine>('engine')
  const [playing, setPlaying] = useState(() => typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  /** How far the driver gear or the crank has turned, in degrees. */
  const [turned, setTurned] = useState(0)
  /** Speed shown on the board, rpm: slow enough to follow. */
  const [speed, setSpeed] = useState(10)
  const [train, setTrain] = useState<GearTrain>({ driver: 20, driven: 40, idler: 0, module: 3, rpm: 120, torque: 10 })
  const [idlerTeeth, setIdlerTeeth] = useState(16)
  const [engine, setEngine] = useState<Engine>({ bore: 86, stroke: 86, rod: 145, cr: 10, rpm: 3000, cylinders: 1 })
  const [chart, setChart] = useState<Chart>('piston')
  const [labels, setLabels] = useState(true)
  const [pick, setPick] = useState<string | null>(null)
  const [ref, { w, h }] = useSize<HTMLDivElement>()

  useEffect(() => {
    if (!playing || !active) return
    let frame = 0
    let last = performance.now()
    const step = (t: number) => {
      const dt = Math.min(100, t - last)
      last = t
      setTurned((d) => d + (speed * 6 * dt) / 1000)
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing, active, speed])

  const cycle = wrapDeg(turned, 720)
  const tap: Tap = (id, label) => ({
    role: 'button',
    tabIndex: 0,
    'aria-label': label,
    className: 'cursor-pointer outline-none focus-visible:outline-2 focus-visible:outline-b-hi',
    onClick: (ev) => {
      ev.stopPropagation()
      setPick(id)
    },
    onKeyDown: (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault()
        setPick(id)
      }
    },
  })

  const info = pick ? (machine === 'gears' ? gearInfo(pick, train, turned) : engineInfo(pick, engine, cycle)) : null
  const wide = w >= 820
  const nudge = (by: number) => {
    setPlaying(false)
    setTurned((d) => Math.max(0, d + by))
  }
  const stepBy = machine === 'engine' ? 15 : 5
  const facts = gearTrainFacts(train)
  const sizes = engineSizes(engine)
  const work = useMemo(() => cycleWork(engine), [engine])
  const now = momentOf(engine, cycle)
  const realSpeed = machine === 'gears' ? train.rpm : engine.rpm

  const title =
    machine === 'gears'
      ? `Gear train ${train.driver} : ${train.driven}${train.idler ? ` with a ${train.idler}-tooth idler` : ''} · tap a gear`
      : `Four-stroke engine, ${engine.cylinders === 1 ? 'one cylinder' : 'four in a line'} · tap a part to learn about it`

  return (
    <div className="flex h-full min-h-0 gap-1 max-lg:flex-col">
      <Area
        className="flex-1"
        icon={<Cog className="size-4" />}
        title={title}
        tools={
          <>
            <IconButton label={playing ? 'Pause' : 'Play'} active={playing} onClick={() => setPlaying((v) => !v)}>
              {playing ? <Pause className="size-4.5" /> : <Play className="size-4.5" />}
            </IconButton>
            <IconButton label={`Back ${stepBy}°`} onClick={() => nudge(-stepBy)}>
              <StepBack className="size-4.5" />
            </IconButton>
            <IconButton label={`On ${stepBy}°`} onClick={() => nudge(stepBy)}>
              <StepForward className="size-4.5" />
            </IconButton>
            <IconButton label="Back to the start" onClick={() => setTurned(0)}>
              <RotateCcw className="size-4.5" />
            </IconButton>
            <span className="mx-1 h-6 w-px bg-b-ink/10" />
            <Segmented
              label="Which machine"
              value={machine}
              onChange={(m) => {
                setMachine(m)
                setPick(null)
              }}
              options={[
                ['gears', 'Gear train'],
                ['engine', 'Engine'],
              ]}
            />
          </>
        }
      >
        <div ref={ref} className="absolute inset-0 overflow-hidden">
          {w && h ? (
            machine === 'gears' ? (
              <GearScene train={train} turned={turned} w={w} h={h} labels={labels} pick={pick} tap={tap} onClear={() => setPick(null)} cardOpen={!!info && w > 900} />
            ) : (
              <EngineScene e={engine} cycle={cycle} w={w} h={h} labels={labels} chart={chart} pick={pick} tap={tap} onClear={() => setPick(null)} />
            )
          ) : null}
          {info ? <PartCard info={info} onClose={() => setPick(null)} moving className={(machine === 'engine' && wide) || w > 900 ? 'left-auto right-3' : undefined} /> : null}
        </div>
      </Area>

      <Sidebar title="Machines">
        {switcher}
        {machine === 'gears' ? (
          <>
            <Panel title="Gears">
              <div className="grid grid-cols-2 gap-2">
                <NumField label="Driver teeth N₁" value={train.driver} min={10} max={80} step={1} onCommit={(v) => setTrain(fixTrain({ ...train, driver: v }))} />
                <NumField label="Driven teeth N₂" value={train.driven} min={10} max={120} step={1} onCommit={(v) => setTrain(fixTrain({ ...train, driven: v }))} />
                <NumField label="Module m (mm)" value={train.module} min={1} max={10} step={0.5} onCommit={(v) => setTrain(fixTrain({ ...train, module: v }))} />
                {train.idler ? (
                  <NumField
                    label="Idler teeth"
                    value={train.idler}
                    min={10}
                    max={60}
                    step={1}
                    onCommit={(v) => {
                      setIdlerTeeth(v)
                      setTrain(fixTrain({ ...train, idler: v }))
                    }}
                  />
                ) : null}
              </div>
              <Segmented
                label="Idler gear"
                value={train.idler ? 'idler' : 'none'}
                onChange={(v) => setTrain(fixTrain({ ...train, idler: v === 'idler' ? idlerTeeth : 0 }))}
                options={[
                  ['none', 'Two gears'],
                  ['idler', 'Add an idler'],
                ]}
              />
              <p className="text-sm text-b-ink/55">All the gears share one module, the size of their teeth, or they could not mesh.</p>
            </Panel>
            <Panel title="Input (the driver)">
              <div className="grid grid-cols-2 gap-2">
                <NumField label="Speed n₁ (rpm)" value={train.rpm} min={1} max={6000} step={10} onCommit={(v) => setTrain(fixTrain({ ...train, rpm: v }))} />
                <NumField label="Torque T₁ (N·m)" value={train.torque} min={0.1} max={5000} step={1} onCommit={(v) => setTrain(fixTrain({ ...train, torque: v }))} />
              </div>
            </Panel>
            <Panel title="Worked out">
              <Lines lines={trainLines(train, facts)} />
            </Panel>
          </>
        ) : (
          <>
            <Panel title="Engine">
              <Segmented
                label="Cylinders"
                value={engine.cylinders === 1 ? 'one' : 'four'}
                onChange={(v) => setEngine({ ...engine, cylinders: v === 'one' ? 1 : 4 })}
                options={[
                  ['one', 'One cylinder'],
                  ['four', 'Four in a line'],
                ]}
              />
              <div className="grid grid-cols-2 gap-2">
                <NumField label="Bore B (mm)" value={engine.bore} min={30} max={160} step={1} onCommit={(v) => setEngine(fixEngine({ ...engine, bore: v }))} />
                <NumField label="Stroke S (mm)" value={engine.stroke} min={30} max={160} step={1} onCommit={(v) => setEngine(fixEngine({ ...engine, stroke: v }))} />
                <NumField
                  label="Rod length l (mm)"
                  value={engine.rod}
                  min={minRod(engine.bore, engine.stroke)}
                  max={4 * engine.stroke}
                  step={1}
                  onCommit={(v) => setEngine(fixEngine({ ...engine, rod: v }))}
                />
                <NumField label="Compression ratio" value={engine.cr} min={4} max={22} step={0.5} onCommit={(v) => setEngine(fixEngine({ ...engine, cr: v }))} />
                <NumField label="Engine speed (rpm)" value={engine.rpm} min={300} max={9000} step={100} onCommit={(v) => setEngine(fixEngine({ ...engine, rpm: v }))} />
              </div>
            </Panel>
            <Panel title="Graph">
              <div role="group" aria-label="What the graph shows" className="grid grid-cols-3 gap-1 rounded-md bg-b-field p-0.5">
                {(
                  [
                    ['strokes', 'Strokes'],
                    ['piston', 'Piston'],
                    ['pressure', 'Pressure'],
                    ['torque', 'Torque'],
                    ['pv', 'p–V'],
                  ] as const
                ).map(([v, text]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={chart === v}
                    onClick={() => setChart(v)}
                    className={cn('h-9 rounded px-2 text-sm font-semibold text-b-ink/65 hover:text-b-ink', chart === v && 'bg-b-chip text-b-ink shadow-[inset_0_-2px_0_var(--b-hi)]')}
                  >
                    {text}
                  </button>
                ))}
              </div>
              <p className="text-sm text-b-ink/55">{CHART_NOTE[chart]}</p>
            </Panel>
            <Panel title={engine.cylinders === 1 ? 'Right now' : 'Right now, cylinder 1'}>
              <Lines lines={nowLines(engine, now)} />
            </Panel>
            <Panel title="Engine size and power">
              <Lines lines={sizeLines(engine, sizes, work)} />
            </Panel>
          </>
        )}
        <Panel title="Playback">
          <label className="flex flex-col gap-1.5 text-sm text-b-ink/70">
            <span>
              Shown at <b className="text-b-ink">{speed} rpm</b>
            </span>
            <input type="range" min={1} max={60} step={1} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="h-8 w-full" style={{ accentColor: YELLOW }} />
          </label>
          <p className="text-sm text-b-ink/55">
            {realSpeed > speed
              ? `The sums use the real speed, ${num(realSpeed, 0)} rpm. The board shows it ${num(realSpeed / speed, 0)} times slower so the class can follow it.`
              : `The sums use the real speed, ${num(realSpeed, 0)} rpm.`}
          </p>
          <Segmented
            label="Labels"
            value={labels ? 'on' : 'off'}
            onChange={(v) => setLabels(v === 'on')}
            options={[
              ['on', 'Labels on'],
              ['off', 'Labels off'],
            ]}
          />
        </Panel>
      </Sidebar>
    </div>
  )
}

const CHART_NOTE: Record<Chart, string> = {
  strokes: 'Which stroke each cylinder is on. The yellow marks are the sparks.',
  piston: 'How far the piston is below the top. It is not a pure wave: the rod tilts, so the piston is quicker near the top.',
  pressure: 'The gas pressure through the four strokes: squeezed, then burnt, then let out.',
  torque: 'The turning effort on the crankshaft. One cylinder pushes only once in two turns; four in a line push every half turn.',
  pv: 'Pressure against volume. The area inside the loop is the work the gas does each cycle.',
}

function Lines({ lines }: { lines: Line[] }) {
  return (
    <dl className="-my-1 divide-y divide-b-ink/5">
      {lines.map((l, i) => (
        <div key={i} className="py-2">
          <dt className="text-[0.8125rem] font-medium text-b-ink/55">{l.label}</dt>
          <dd className="text-base font-semibold text-b-ink tabular-nums">{l.value}</dd>
          {l.working ? <dd className="mt-0.5 font-mono text-xs leading-snug text-b-hint/85">{l.working}</dd> : null}
        </div>
      ))}
    </dl>
  )
}

/* ---------- Gear train ---------- */

type GearKey = keyof typeof GEAR_NAME

function gearPath(m: number, N: number, holes = true) {
  let d = toPath(gearOutline(m, N))
  const rf = (m * N) / 2 - 1.25 * m
  const hub = Math.max(1.4 * m, 0.24 * rf)
  d += circlePath(0, 0, hub)
  if (holes && rf > hub * 3) {
    const count = N >= 60 ? 6 : 5
    const ring = (0.82 * rf + hub) / 2
    const hr = (0.82 * rf - hub) / 4
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count) * 2 * Math.PI
      d += circlePath(ring * Math.cos(a), ring * Math.sin(a), hr)
    }
  }
  return d
}

/** Where each gear sits and how far it has turned. The driver turns clockwise. */
function placeGears(g: GearTrain, turned: number) {
  const list: { key: GearKey; N: number }[] = [{ key: 'driver', N: g.driver }, ...(g.idler ? [{ key: 'idler' as const, N: g.idler }] : []), { key: 'driven', N: g.driven }]
  const tilt = g.idler ? rad(18) : 0
  const out: { key: GearKey; N: number; c: P; angle: number; dir: number }[] = []
  list.forEach((x, i) => {
    if (i === 0) {
      out.push({ ...x, c: [0, 0], angle: -rad(turned), dir: 0 })
      return
    }
    const prev = out[i - 1]
    const dir = g.idler ? (i === 1 ? tilt : -tilt) : 0
    const a = (g.module * (prev.N + x.N)) / 2
    out.push({ ...x, c: [prev.c[0] + a * Math.cos(dir), prev.c[1] + a * Math.sin(dir)], angle: meshAngle({ angle: prev.angle, teeth: prev.N }, x.N, dir), dir })
  })
  return out
}

function GearScene({
  train,
  turned,
  w,
  h,
  labels,
  pick,
  tap,
  onClear,
  cardOpen,
}: {
  train: GearTrain
  turned: number
  w: number
  h: number
  labels: boolean
  pick: string | null
  tap: Tap
  onClear: () => void
  cardOpen: boolean
}) {
  const m = train.module
  const shapes = useMemo(
    () => ({ driver: gearPath(m, train.driver), idler: train.idler ? gearPath(m, train.idler) : '', driven: gearPath(m, train.driven) }),
    [m, train.driver, train.idler, train.driven],
  )
  const placed = placeGears(train, turned)
  const ra = (N: number) => (m * (N + 2)) / 2
  const xlo = Math.min(...placed.map((p) => p.c[0] - ra(p.N)))
  const xhi = Math.max(...placed.map((p) => p.c[0] + ra(p.N)))
  const ylo = Math.min(...placed.map((p) => p.c[1] - ra(p.N)))
  const yhi = Math.max(...placed.map((p) => p.c[1] + ra(p.N)))
  const bw = cardOpen ? w - 460 : w
  const top = 96
  const bottom = 100
  const k = Math.min((bw - 80) / (xhi - xlo), (h - top - bottom) / (yhi - ylo))
  const ox = (bw - k * (xhi - xlo)) / 2 - k * xlo
  const oy = top + (h - top - bottom - k * (yhi - ylo)) / 2 + k * yhi
  const X = (x: number) => ox + k * x
  const Y = (y: number) => oy - k * y

  // The first mesh: pitch point and line of action (20°, the driver pushing clockwise).
  const [g0, g1] = placed
  const pitchPoints = placed.slice(1).map((gp, i) => {
    const prev = placed[i]
    const r = (m * prev.N) / 2
    return [prev.c[0] + r * Math.cos(gp.dir), prev.c[1] + r * Math.sin(gp.dir)] as P
  })
  const P0 = pitchPoints[0]
  const lineDir = g1.dir + rad(110)
  const d: P = [Math.cos(lineDir), Math.sin(lineDir)]
  const foot = (c: P): P => {
    const t = (c[0] - P0[0]) * d[0] + (c[1] - P0[1]) * d[1]
    return [P0[0] + t * d[0], P0[1] + t * d[1]]
  }
  // The line runs between the two base circles; draw it a little past each.
  const along = (c: P) => (c[0] - P0[0]) * d[0] + (c[1] - P0[1]) * d[1]
  const t1 = along(foot(g0.c))
  const t2 = along(foot(g1.c))
  const ext = 0.25 * Math.abs(t1 - t2) + 2 * m
  const ends = [Math.max(t1, t2) + ext, Math.min(t1, t2) - ext].map((t) => [P0[0] + t * d[0], P0[1] + t * d[1]] as P)
  const ratio = train.driven / train.driver
  const turnsOf = (N: number) => (turned / 360) * (train.driver / N)

  return (
    <>
      <svg width={w} height={h} className="absolute inset-0 select-none" onClick={onClear} role="group" aria-label="Gear train">
        <defs>
          {(Object.keys(GEAR_COLOUR) as GearKey[]).map((key) => (
            <radialGradient key={key} id={`gear-${key}`} cx="40%" cy="35%" r="75%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity={0.35} />
              <stop offset="55%" stopColor={GEAR_COLOUR[key]} stopOpacity={1} />
              <stop offset="100%" stopColor={GEAR_COLOUR[key]} stopOpacity={0.8} />
            </radialGradient>
          ))}
        </defs>
        {placed.map((gp) => {
          const N = gp.N
          const rf = (m * N) / 2 - 1.25 * m
          const hub = Math.max(1.4 * m, 0.24 * rf)
          const markR = rf > hub * 3 ? (0.82 * rf + hub) / 2 : (rf + hub) / 2
          const on = pick === gp.key
          return (
            <g key={gp.key} {...tap(gp.key, `${GEAR_NAME[gp.key]} gear, ${N} teeth`)}>
              <g transform={`translate(${X(gp.c[0])} ${Y(gp.c[1])}) scale(${k} ${-k}) rotate(${(gp.angle * 180) / Math.PI})`}>
                <path d={shapes[gp.key]} fill={`url(#gear-${gp.key})`} fillRule="evenodd" stroke={on ? YELLOW : C.dark} strokeWidth={on ? 2.5 : 1.2} vectorEffect={NS} />
                <circle r={hub * 0.82} fill="#23272d" stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
                <rect x={-hub * 0.18} y={hub * 0.5} width={hub * 0.36} height={hub * 0.36} fill={GEAR_COLOUR[gp.key]} />
                <circle cx={markR} r={Math.max(0.7 * m, 0.07 * rf)} fill="#fafafa" stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
              </g>
            </g>
          )
        })}

        {labels ? (
          <g pointerEvents="none">
            {placed.map((gp) => (
              <circle key={gp.key} cx={X(gp.c[0])} cy={Y(gp.c[1])} r={(k * m * gp.N) / 2} fill="none" stroke="rgb(var(--b-ink-rgb) / 0.4)" strokeWidth={1} strokeDasharray="6 5" />
            ))}
            <line x1={X(ends[0][0])} y1={Y(ends[0][1])} x2={X(ends[1][0])} y2={Y(ends[1][1])} stroke="#38bdf8" strokeWidth={2.5} strokeDasharray="9 5" />
            <rect x={X(ends[1][0]) + 6} y={Y(ends[1][1]) - 4} width={132} height={22} rx={4} fill="var(--b-field)" opacity={0.9} />
            <text x={X(ends[1][0]) + 14} y={Y(ends[1][1]) + 11} fontSize={12} fill="#7dd3fc">
              line of action, 20°
            </text>
          </g>
        ) : null}
        {pitchPoints.map((pp, i) => (
          <g key={i} {...tap('mesh', 'Where the teeth meet')}>
            <circle cx={X(pp[0])} cy={Y(pp[1])} r={14} fill="transparent" />
            <circle cx={X(pp[0])} cy={Y(pp[1])} r={5} fill={YELLOW} stroke={C.dark} strokeWidth={1.5} />
          </g>
        ))}

        {placed.map((gp, i) => {
          const R = (k * m * (gp.N + 2)) / 2 + 14
          const cw = i % 2 === 0
          const cx = X(gp.c[0])
          const cy = Y(gp.c[1])
          const rpm = (train.rpm * train.driver) / gp.N
          const above = gp.key === 'idler'
          return (
            <g key={gp.key} pointerEvents="none">
              <RotArrow cx={cx} cy={cy} R={R} cw={cw} colour={GEAR_COLOUR[gp.key]} />
              <text x={cx} y={above ? cy - R - 30 : cy + R + 14} textAnchor="middle" fontSize={15} fontWeight={600} fill={pick === gp.key ? YELLOW : 'rgb(var(--b-ink-rgb) / 0.9)'}>
                {GEAR_NAME[gp.key]}
              </text>
              <text x={cx} y={above ? cy - R - 12 : cy + R + 32} textAnchor="middle" fontSize={13} fill="rgb(var(--b-ink-rgb) / 0.6)">
                {gp.N} teeth · {num(rpm)} rpm · {cw ? 'clockwise' : 'anticlockwise'}
              </text>
            </g>
          )
        })}

        <text x={bw / 2} y={h - 22} textAnchor="middle" fontSize={15} fill="rgb(var(--b-ink-rgb) / 0.75)" pointerEvents="none">
          {ratio === 1
            ? 'Same number of teeth: both gears turn at the same speed.'
            : ratio > 1
              ? `Watch the white dots: the driver turns ${num(ratio)} times for each turn of the driven gear. Slower, but ${num(ratio)} times the torque.`
              : `Watch the white dots: the driven gear turns ${num(1 / ratio)} times for each turn of the driver. Faster, but less torque.`}
        </text>
      </svg>
      <p className="pointer-events-none absolute left-3 top-3 rounded-md bg-b-field/85 px-3 py-2 text-sm tabular-nums text-b-ink/75">
        {placed.map((gp, i) => (
          <span key={gp.key}>
            {i ? ' · ' : ''}
            {GEAR_NAME[gp.key]} <b className="text-b-ink">{num(turnsOf(gp.N), 1)}</b> turns
          </span>
        ))}
      </p>
    </>
  )
}

/** A curved arrow over a wheel showing which way it turns. */
function RotArrow({ cx, cy, R, cw, colour }: { cx: number; cy: number; R: number; cw: boolean; colour: string }) {
  const a0 = rad(cw ? 140 : 40)
  const a1 = rad(cw ? 40 : 140)
  const pt = (a: number): P => [cx + R * Math.cos(a), cy - R * Math.sin(a)]
  const s = pt(a0)
  const e = pt(a1)
  const dir: P = cw ? [Math.sin(a1), Math.cos(a1)] : [-Math.sin(a1), -Math.cos(a1)]
  const perp: P = [-dir[1], dir[0]]
  const tip: P = [e[0] + dir[0] * 9, e[1] + dir[1] * 9]
  return (
    <g>
      <path d={`M${s[0]} ${s[1]}A${R} ${R} 0 0 ${cw ? 1 : 0} ${e[0]} ${e[1]}`} fill="none" stroke={colour} strokeWidth={2.5} strokeLinecap="round" />
      <path d={`M${tip[0]} ${tip[1]}L${e[0] + perp[0] * 6} ${e[1] + perp[1] * 6}L${e[0] - perp[0] * 6} ${e[1] - perp[1] * 6}Z`} fill={colour} />
    </g>
  )
}

function trainLines(g: GearTrain, f: ReturnType<typeof gearTrainFacts>): Line[] {
  const lines: Line[] = [
    {
      label: 'Gear ratio',
      value: `${num(f.ratio)} : 1`,
      working: g.idler
        ? `N₂ ÷ N₁ = ${g.driven} ÷ ${g.driver}. The idler cancels out: (${g.idler} ÷ ${g.driver}) × (${g.driven} ÷ ${g.idler}) = ${num(f.ratio)}`
        : `N₂ ÷ N₁ = ${g.driven} ÷ ${g.driver} = ${num(f.ratio)}`,
    },
    { label: 'Output speed n₂', value: `${num(f.outRpm)} rpm`, working: `n₂ = n₁ × N₁ ÷ N₂ = ${num(g.rpm)} × ${g.driver} ÷ ${g.driven} = ${num(f.outRpm)} rpm` },
    { label: 'Output torque T₂ (no friction)', value: `${num(f.outTorque)} N·m`, working: `T₂ = T₁ × N₂ ÷ N₁ = ${num(g.torque)} × ${g.driven} ÷ ${g.driver} = ${num(f.outTorque)} N·m` },
    {
      label: 'Direction',
      value: f.sameWay ? 'Same way as the driver' : 'Opposite way to the driver',
      working: f.sameWay ? 'Each mesh reverses the turn. Two meshes reverse it twice.' : 'Meshing gears always turn opposite ways.',
    },
    {
      label: 'Centre distance',
      value: `${num(f.centre)} mm`,
      working: g.idler
        ? `m(N₁ + Nᵢ) ÷ 2 + m(Nᵢ + N₂) ÷ 2 = ${num((g.module * (g.driver + g.idler)) / 2)} + ${num((g.module * (g.idler + g.driven)) / 2)} (along the gears)`
        : `a = m(N₁ + N₂) ÷ 2 = ${g.module} × ${g.driver + g.driven} ÷ 2 = ${num(f.centre)} mm`,
    },
    { label: 'Pitch-line speed', value: `${num(f.v, 3)} m/s`, working: `v = πd₁n₁ ÷ 60 = π × ${num(f.d1 / 1000, 3)} × ${num(g.rpm)} ÷ 60 = ${num(f.v, 3)} m/s` },
    {
      label: 'Power through the gears',
      value: `${num(f.power, 1)} W`,
      working: `P = 2πn₁T₁ ÷ 60 = 2π × ${num(g.rpm)} × ${num(g.torque)} ÷ 60 = ${num(f.power, 1)} W. The same comes out, less friction: speed falls as torque rises.`,
    },
  ]
  return lines
}

function gearInfo(id: string, g: GearTrain, turned: number): Info | null {
  const m = g.module
  const f = gearTrainFacts(g)
  if (id === 'mesh') {
    const d1 = f.d1 / 1000
    const Ft = (2 * g.torque) / d1
    const next = g.idler || g.driven
    return {
      title: 'Where the teeth meet',
      what: 'The pitch point. Here the pitch circles roll on each other without slipping, so the teeth of both gears pass it at the same speed.',
      lines: [
        { label: 'Pitch-line speed', value: `${num(f.v, 3)} m/s`, working: `v = πd₁n₁ ÷ 60 = π × ${num(d1, 3)} × ${num(g.rpm)} ÷ 60` },
        { label: 'Teeth meeting each second', value: num((g.driver * g.rpm) / 60, 1), working: `N₁ × n₁ ÷ 60 = ${g.driver} × ${num(g.rpm)} ÷ 60` },
        { label: 'Circular pitch (tooth to tooth)', value: `${num(Math.PI * m)} mm`, working: `p = πm = π × ${m}` },
        { label: 'Push on each tooth, along the pitch circle', value: `${num(Ft, 1)} N`, working: `Fₜ = 2T₁ ÷ d₁ = 2 × ${num(g.torque)} ÷ ${num(d1, 3)}` },
        {
          label: 'Push along the line of action',
          value: `${num(Ft / Math.cos(rad(20)), 1)} N`,
          working: `F = Fₜ ÷ cos 20° = ${num(Ft, 1)} ÷ 0.940. Teeth push along this line, 20° off the tangent: the pressure angle.`,
        },
        { label: 'Centre distance', value: `${num((m * (g.driver + next)) / 2)} mm`, working: `a = m(N₁ + N₂) ÷ 2 = ${m} × ${g.driver + next} ÷ 2` },
      ],
      hint: 'The blue dashed line is the line of action. Every contact between the teeth happens on it.',
    }
  }
  const key = id as GearKey
  const N = key === 'driver' ? g.driver : key === 'idler' ? g.idler : key === 'driven' ? g.driven : 0
  if (!N) return null
  const rpm = (g.rpm * g.driver) / N
  const cw = key === 'driver' || (key === 'driven' && g.idler > 0)
  const turns = (turned / 360) * (g.driver / N)
  const what =
    key === 'driver'
      ? 'The gear the motor turns. Its teeth push the next gear round, one tooth at a time.'
      : key === 'idler'
        ? 'Sits between two gears. It makes the driven gear turn the same way as the driver, without changing the ratio.'
        : 'The gear being turned. More teeth than the driver: slower but stronger. Fewer: faster but weaker.'
  return {
    title: `${GEAR_NAME[key]} gear`,
    what,
    lines: [
      { label: 'Teeth', value: String(N) },
      { label: 'Pitch circle diameter', value: `${num(m * N)} mm`, working: `d = mN = ${m} × ${N}` },
      { label: 'Tip (outside) diameter', value: `${num(m * (N + 2))} mm`, working: `dₐ = m(N + 2) = ${m} × ${N + 2}` },
      { label: 'Root diameter', value: `${num(m * (N - 2.5))} mm`, working: `d_f = m(N − 2.5) = ${m} × ${num(N - 2.5)}` },
      {
        label: 'Speed',
        value: `${num(rpm)} rpm, ${cw ? 'clockwise' : 'anticlockwise'}`,
        working: key === 'driver' ? 'The input speed.' : `n = n₁ × N₁ ÷ N = ${num(g.rpm)} × ${g.driver} ÷ ${N}`,
      },
      key === 'idler'
        ? { label: 'Torque', value: 'None on its own shaft', working: 'It takes the push in on one side and passes it out on the other.' }
        : key === 'driver'
          ? { label: 'Torque', value: `${num(g.torque)} N·m`, working: 'The input torque.' }
          : { label: 'Torque', value: `${num(f.outTorque)} N·m`, working: `T₂ = T₁ × N₂ ÷ N₁ = ${num(g.torque)} × ${g.driven} ÷ ${g.driver}` },
      { label: 'Turns so far', value: num(turns, 2), working: key === 'driver' ? undefined : `${num(turned / 360, 2)} driver turns × ${g.driver} ÷ ${N}` },
    ],
    hint: 'Count the white dot to check the speeds.',
  }
}

/* ---------- Engine ---------- */

function layoutOf(e: Engine) {
  const B = e.bore
  const r = e.stroke / 2
  const l = e.rod
  const s = engineSizes(e)
  const cH = 0.42 * B
  const skirt = 0.38 * B
  const wall = 0.14 * B
  const chamber = (s.clearance * 1000) / s.area
  const tdc = -(r + l) - cH
  const bdc = -(l - r) - cH
  const yHead = tdc - chamber
  const headTop = yHead - 0.62 * B
  const R0 = 0.11 * B
  const Lv = 0.1 * B
  const camY = headTop - 0.33 * B - R0
  const coverTop = camY - R0 - Lv - 0.1 * B
  const linerBottom = -(l - r) + skirt
  const caseTop = linerBottom - 0.1 * B
  const caseHalf = Math.max(1.3 * r + 0.25 * B, B / 2 + wall + 0.06 * B)
  const caseBottom = 1.4 * r + 0.22 * B
  const pitch = 1.32 * B
  const blockHalf4 = 1.5 * pitch + B / 2 + wall
  const journal = 1.5 * pitch + 0.6 * pitch
  return {
    B,
    r,
    l,
    cH,
    skirt,
    wall,
    chamber,
    tdc,
    bdc,
    yHead,
    headTop,
    R0,
    Lv,
    camY,
    coverTop,
    linerBottom,
    caseTop,
    caseHalf,
    caseBottom,
    pitch,
    blockHalf4,
    journal,
    flywheel: caseBottom - 0.05 * B,
    half: Math.max(caseHalf, 0.98 * B),
    half4: journal + 0.2 * B,
    top: coverTop,
    bottom: caseBottom,
  }
}
type Layout = ReturnType<typeof layoutOf>

/** The crank web with its counterweight, crankpin straight up. */
function crankShape(r: number, B: number): P[] {
  const pts: P[] = []
  const R = 1.12 * r
  for (let a = 35; a <= 145; a += 5) pts.push([R * Math.cos(rad(a)), R * Math.sin(rad(a))])
  const half = 0.3 * r + 0.06 * B
  pts.push([-half, 0])
  for (let a = 180; a <= 360; a += 15) pts.push([half * Math.cos(rad(a)), -r + half * Math.sin(rad(a))])
  pts.push([half, 0])
  return pts
}

/** A cam: a base circle with one lobe that lifts its valve. */
function camShape(R0: number, Lv: number): P[] {
  const pts: P[] = []
  for (let a = -180; a < 180; a += 4) {
    const rr = Math.abs(a) < 52.5 ? R0 + Lv * Math.cos((Math.PI * a) / 105) : R0
    pts.push([rr * Math.cos(rad(a)), rr * Math.sin(rad(a))])
  }
  return pts
}

/** Turned so its lobe meets the valve exactly when the valve is fully open. */
function camTurn(cycle: number, which: 'intake' | 'exhaust') {
  const mid = which === 'intake' ? 95 : 625
  return 90 + wrapDeg((cycle - mid) / 2 + 180, 360) - 180
}

function sparkLevel(cycle: number) {
  const c = wrapDeg(cycle, 720)
  return c >= 350 && c < 380 ? Math.max(0, 1 - Math.abs(c - 357) / 23) : 0
}

function gasOpacity(e: Engine, cycle: number) {
  const p = cylinderPressure(e, cycle)
  const peak = cylinderPressure(e, 360)
  return 0.2 + 0.6 * Math.min(1, Math.max(0, Math.log(p) / Math.log(peak)))
}

function momentOf(e: Engine, cycle: number) {
  const theta = wrapDeg(cycle, 360)
  return {
    cycle: wrapDeg(cycle, 720),
    theta,
    x: pistonDrop(e, theta),
    v: pistonSpeed(e, theta),
    V: cylinderVolume(e, cycle),
    p: cylinderPressure(e, cycle),
    F: pistonForce(e, cycle),
    phi: rodAngle(e, theta),
    T: crankTorque(e, cycle),
    st: strokeAt(cycle),
  }
}
type Moment = ReturnType<typeof momentOf>

function totalTorque(e: Engine, cycle: number) {
  let t = 0
  for (let c = 0; c < e.cylinders; c++) t += crankTorque(e, cycle - FIRING_OFFSET[c])
  return t
}

function EngineScene({
  e,
  cycle,
  w,
  h,
  labels,
  chart,
  pick,
  tap,
  onClear,
}: {
  e: Engine
  cycle: number
  w: number
  h: number
  labels: boolean
  chart: Chart
  pick: string | null
  tap: Tap
  onClear: () => void
}) {
  const g = useMemo(() => layoutOf(e), [e])
  const web = useMemo(() => crankShape(g.r, g.B), [g])
  const cam = useMemo(() => camShape(g.R0, g.Lv), [g])
  const wide = w >= 820
  const split = w * 0.56
  // The banner wraps to three lines in a narrow column.
  const bannerH = (wide ? w - split : w) < 560 ? 96 : 76
  const engineBox: Box = wide ? { x: 0, y: 0, w: split, h } : { x: 0, y: bannerH, w, h: (h - bannerH) * 0.64 }
  const insetBox: Box | null = wide ? { x: split, y: bannerH + 14, w: w - split - 12, h: Math.min(240, (h - bannerH) * 0.4) } : null
  const chartBox: Box = insetBox
    ? { x: split, y: insetBox.y + insetBox.h + 10, w: w - split - 12, h: h - (insetBox.y + insetBox.h + 10) - 12 }
    : { x: 12, y: engineBox.y + engineBox.h + 6, w: w - 24, h: h - (engineBox.y + engineBox.h) - 14 }
  const bannerStyle: CSSProperties = wide ? { left: split, top: 10, width: w - split - 12 } : { left: 12, top: 8, right: 12 }
  const parts = { e, cycle, g, web, cam, labels, pick, tap }

  return (
    <>
      <svg width={w} height={h} className="absolute inset-0 select-none" onClick={onClear} role="group" aria-label="Four-stroke engine">
        {e.cylinders === 1 ? <SingleEngine {...parts} box={engineBox} /> : <FourEngine {...parts} box={engineBox} />}
        {insetBox ? <TimingInset cycle={cycle} box={insetBox} pick={pick} tap={tap} /> : null}
        {chartBox.h > 110 ? <EngineChart e={e} cycle={cycle} box={chartBox} mode={chart} /> : null}
      </svg>
      <StrokeBanner e={e} cycle={cycle} style={bannerStyle} />
    </>
  )
}

interface PartsProps {
  e: Engine
  cycle: number
  g: Layout
  web: P[]
  cam: P[]
  labels: boolean
  pick: string | null
  tap: Tap
  box: Box
}

function StrokeBanner({ e, cycle, style }: { e: Engine; cycle: number; style: CSSProperties }) {
  let st = strokeAt(cycle)
  let title = `${st.name} stroke`
  let text: string = st.what
  if (e.cylinders === 4) {
    const firing = [0, 1, 2, 3].find((c) => strokeAt(cycle - FIRING_OFFSET[c]).name === 'Power') ?? 0
    st = STROKES[2]
    title = `Power stroke in cylinder ${firing + 1}`
    text = `Firing order 1-3-4-2: a cylinder fires every half turn of the crank, so the engine gets four pushes for every two turns. Crank angle ${Math.round(wrapDeg(cycle, 360))}°.`
  } else {
    text = `${st.what} Crank angle ${Math.round(wrapDeg(cycle, 360))}°, ${Math.round(wrapDeg(cycle, 720))}° of the 720° cycle.`
  }
  return (
    <div className="pointer-events-none absolute flex items-start gap-3 rounded-md bg-b-field/85 px-3 py-2" style={style}>
      <span className="mt-2 size-3 shrink-0 rounded-full" style={{ background: st.colour }} />
      <div className="min-w-0">
        <p className="font-display text-xl leading-tight" style={{ color: st.colour }}>
          {title}
        </p>
        <p className="text-[0.8125rem] leading-snug text-b-ink/70">{text}</p>
      </div>
    </div>
  )
}

/** One valve with its spring, roller and stem, lifted by its cam. */
function Valve({ x0, lift, g, on }: { x0: number; lift: number; g: Layout; on: boolean }) {
  const { B } = g
  const drop = g.Lv * lift
  const face = g.yHead + drop
  const roller = g.camY + g.R0 + drop + 0.035 * B
  const retainer = roller + 0.06 * B
  const coils = 7
  const spring: P[] = []
  for (let i = 0; i <= coils * 2; i++) spring.push([x0 + (i % 2 ? 0.085 : -0.085) * B, retainer + ((g.headTop - retainer) * i) / (coils * 2)])
  const edge = on ? YELLOW : C.dark
  return (
    <g>
      <path d={'M' + spring.map((p) => p.join(' ')).join('L')} fill="none" stroke="#d4a72c" strokeWidth={1.4} vectorEffect={NS} />
      <rect x={x0 - 0.018 * B} y={roller} width={0.036 * B} height={face - 0.07 * B - roller} fill={C.steel} stroke={edge} strokeWidth={on ? 2 : 0.8} vectorEffect={NS} />
      <rect x={x0 - 0.075 * B} y={retainer - 0.012 * B} width={0.15 * B} height={0.024 * B} fill={C.steelDark} />
      <circle cx={x0} cy={roller} r={0.035 * B} fill={C.steelDark} stroke={C.dark} strokeWidth={0.8} vectorEffect={NS} />
      <path
        d={toPath([
          [x0 - 0.15 * B, face],
          [x0 + 0.15 * B, face],
          [x0 + 0.03 * B, face - 0.07 * B],
          [x0 - 0.03 * B, face - 0.07 * B],
        ])}
        fill={C.steel}
        stroke={edge}
        strokeWidth={on ? 2 : 1}
        vectorEffect={NS}
      />
    </g>
  )
}

function SparkPlug({ x0, g, cycle, on }: { x0: number; g: Layout; cycle: number; on: boolean }) {
  const { B } = g
  const spark = sparkLevel(cycle)
  const star: P[] = []
  for (let i = 0; i < 16; i++) {
    const rr = (i % 2 ? 0.05 : 0.14) * B * (0.6 + 0.4 * spark)
    const a = (i / 16) * Math.PI * 2
    star.push([x0 + rr * Math.cos(a), g.yHead + 0.05 * B + rr * Math.sin(a)])
  }
  const edge = on ? YELLOW : C.dark
  return (
    <g>
      <rect x={x0 - 0.06 * B} y={g.yHead - 0.5 * B} width={0.12 * B} height={0.5 * B} fill={C.steelDark} stroke={edge} strokeWidth={on ? 2 : 0.8} vectorEffect={NS} />
      <rect x={x0 - 0.045 * B} y={g.headTop - 0.22 * B} width={0.09 * B} height={0.3 * B} rx={0.02 * B} fill={C.plug} stroke={edge} strokeWidth={on ? 2 : 0.8} vectorEffect={NS} />
      <rect x={x0 - 0.022 * B} y={g.headTop - 0.27 * B} width={0.044 * B} height={0.06 * B} fill={C.steel} />
      <rect x={x0 - 0.008 * B} y={g.yHead - 0.005 * B} width={0.016 * B} height={0.035 * B} fill={C.steel} />
      {spark > 0 ? (
        <>
          <circle cx={x0} cy={g.yHead + 0.08 * B} r={0.45 * B * spark} fill="var(--b-hint)" opacity={0.25 * spark} />
          <path d={toPath(star)} fill="#fef08a" stroke="#f59e0b" strokeWidth={1} vectorEffect={NS} />
        </>
      ) : null}
    </g>
  )
}

function CrankWeb({ web, theta, on }: { web: P[]; theta: number; on: boolean }) {
  return <path d={toPath(web)} transform={`rotate(${theta})`} fill={C.steel} stroke={on ? YELLOW : C.dark} strokeWidth={on ? 2.5 : 1} vectorEffect={NS} />
}

interface Callout {
  id: string
  text: string
  at: P
  side: 'left' | 'right'
}

function Callouts({ items, X, Y, left, right, pick }: { items: Callout[]; X: (x: number) => number; Y: (y: number) => number; left: number; right: number; pick: string | null }) {
  return (
    <g pointerEvents="none" fontSize={13}>
      {items.map((c) => {
        const ax = X(c.at[0])
        const ay = Y(c.at[1])
        const tx = c.side === 'left' ? left : right
        return (
          <g key={c.text}>
            <line x1={ax} y1={ay} x2={c.side === 'left' ? tx + 5 : tx - 5} y2={ay} stroke="rgb(var(--b-ink-rgb) / 0.35)" strokeWidth={1} />
            <circle cx={ax} cy={ay} r={2.5} fill="rgb(var(--b-ink-rgb) / 0.75)" />
            <text x={tx} y={ay + 4.5} textAnchor={c.side === 'left' ? 'end' : 'start'} fill={pick === c.id ? YELLOW : 'rgb(var(--b-ink-rgb) / 0.82)'}>
              {c.text}
            </text>
          </g>
        )
      })}
    </g>
  )
}

function SingleEngine({ e, cycle, g, web, cam, labels, pick, tap, box }: PartsProps) {
  const { B, r } = g
  const theta = wrapDeg(cycle, 360)
  const pinY = -pinHeight(e, theta)
  const crownY = pinY - g.cH
  const cp: P = [r * Math.sin(rad(theta)), -r * Math.cos(rad(theta))]
  const st = strokeAt(cycle)
  const lx = labels ? 128 : 16
  const k = Math.min((box.h - 70) / (g.bottom - g.top), (box.w - 2 * lx) / (2 * g.half))
  const ox = box.x + box.w / 2
  const oy = box.y + 34 + (box.h - 70 - k * (g.bottom - g.top)) / 2 - k * g.top
  const X = (x: number) => ox + k * x
  const Y = (y: number) => oy + k * y
  const edge = (id: string) => (pick === id ? YELLOW : C.dark)
  const width = (id: string) => (pick === id ? 2.5 : 1)
  const liftI = valveLift(cycle, 'intake')
  const liftE = valveLift(cycle, 'exhaust')
  const vx = 0.27 * B

  // Rod outline from the piston pin to the crankpin.
  const pin: P = [0, pinY]
  const len = Math.hypot(cp[0] - pin[0], cp[1] - pin[1])
  const u: P = [(cp[0] - pin[0]) / len, (cp[1] - pin[1]) / len]
  const n: P = [-u[1], u[0]]
  const rod = toPath([
    [pin[0] + n[0] * 0.09 * B, pin[1] + n[1] * 0.09 * B],
    [cp[0] + n[0] * 0.14 * B, cp[1] + n[1] * 0.14 * B],
    [cp[0] - n[0] * 0.14 * B, cp[1] - n[1] * 0.14 * B],
    [pin[0] - n[0] * 0.09 * B, pin[1] - n[1] * 0.09 * B],
  ])
  const port = (side: -1 | 1) =>
    `M${side * vx} ${g.yHead + 0.01 * B}L${side * vx} ${g.yHead - 0.2 * B}L${side * 0.98 * B} ${g.yHead - 0.42 * B}`
  const flow = (side: -1 | 1, lift: number, inward: boolean) =>
    lift > 0.05 ? (
      <path
        d={port(side)}
        fill="none"
        stroke={side < 0 ? STROKES[0].colour : STROKES[3].colour}
        strokeWidth={0.05 * B}
        strokeDasharray={`${0.06 * B} ${0.1 * B}`}
        strokeDashoffset={(inward ? 1 : -1) * cycle * 0.012 * B}
        strokeLinecap="round"
        opacity={Math.min(1, lift * 1.5)}
      />
    ) : null
  const arcR = Math.min(r + 0.3 * B, g.caseHalf - 0.12 * B)
  const arcEnd: P = [arcR * Math.sin(rad(theta)), -arcR * Math.cos(rad(theta))]

  const callouts: Callout[] = [
    { id: 'cam', text: 'Camshaft', at: [-vx - g.R0, g.camY], side: 'left' },
    { id: 'intake', text: 'Fuel and air in', at: [-0.98 * B, g.yHead - 0.42 * B], side: 'left' },
    { id: 'intake', text: 'Intake valve', at: [-vx - 0.018 * B, g.yHead - 0.2 * B + g.Lv * liftI], side: 'left' },
    { id: 'cylinder', text: 'Cylinder', at: [-B / 2 - g.wall, g.linerBottom - 0.25 * B], side: 'left' },
    { id: 'crank', text: 'Crankshaft', at: [-0.12 * B, 0], side: 'left' },
    { id: 'exhaust', text: 'Exhaust out', at: [0.98 * B, g.yHead - 0.42 * B], side: 'right' },
    { id: 'exhaust', text: 'Exhaust valve', at: [vx + 0.018 * B, g.yHead - 0.2 * B + g.Lv * liftE], side: 'right' },
    { id: 'piston', text: 'Piston', at: [B / 2 - 0.03 * B, crownY + 0.2 * B], side: 'right' },
    { id: 'rod', text: 'Connecting rod', at: [(pin[0] + cp[0]) / 2, (pin[1] + cp[1]) / 2], side: 'right' },
  ]

  return (
    <g>
      <g transform={`translate(${ox} ${oy}) scale(${k})`} strokeLinejoin="round">
        {/* Crankcase */}
        <g {...tap('crank', 'Crankshaft')}>
          <rect x={-g.caseHalf} y={g.caseTop} width={2 * g.caseHalf} height={g.caseBottom - g.caseTop} rx={0.22 * B} fill={C.shell} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
          <rect
            x={-g.caseHalf + 0.08 * B}
            y={g.caseTop + 0.08 * B}
            width={2 * (g.caseHalf - 0.08 * B)}
            height={g.caseBottom - g.caseTop - 0.16 * B}
            rx={0.16 * B}
            fill={C.cavity}
          />
        </g>
        {/* Cylinder and the gas in it */}
        <g {...tap('cylinder', 'Cylinder')}>
          <rect x={-B / 2 - g.wall} y={g.yHead} width={B + 2 * g.wall} height={g.linerBottom - g.yHead} fill={C.block} stroke={edge('cylinder')} strokeWidth={width('cylinder')} vectorEffect={NS} />
          <rect x={-B / 2} y={g.yHead} width={B} height={g.linerBottom - g.yHead + 0.12 * B} fill={C.cavity} />
          <rect x={-B / 2} y={g.yHead} width={B} height={crownY - g.yHead} fill={st.colour} opacity={gasOpacity(e, cycle)} />
        </g>
        {/* Crank */}
        <g {...tap('crank', 'Crankshaft')}>
          <CrankWeb web={web} theta={theta} on={pick === 'crank'} />
          <circle r={0.1 * B} fill="#23272d" stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
        </g>
        {labels && theta > 1 ? (
          <path
            d={`M0 ${-arcR}A${arcR} ${arcR} 0 ${theta > 180 ? 1 : 0} 1 ${arcEnd[0]} ${arcEnd[1]}`}
            fill="none"
            stroke={YELLOW}
            strokeWidth={2}
            strokeDasharray="5 4"
            vectorEffect={NS}
            pointerEvents="none"
          />
        ) : null}
        {/* Connecting rod */}
        <g {...tap('rod', 'Connecting rod')}>
          <path d={rod} fill={C.rod} stroke={edge('rod')} strokeWidth={width('rod')} vectorEffect={NS} />
          <circle cx={cp[0]} cy={cp[1]} r={0.19 * B} fill={C.rod} stroke={edge('rod')} strokeWidth={width('rod')} vectorEffect={NS} />
          <circle cx={cp[0]} cy={cp[1]} r={0.08 * B} fill="#2b2f35" />
        </g>
        {/* Piston */}
        <g {...tap('piston', 'Piston')}>
          <rect x={-B / 2 + 0.6} y={crownY} width={B - 1.2} height={g.cH + g.skirt} rx={0.02 * B} fill={C.alu} stroke={edge('piston')} strokeWidth={width('piston')} vectorEffect={NS} />
          {[0.07, 0.12, 0.17].map((t) => (
            <line key={t} x1={-B / 2 + 0.6} x2={B / 2 - 0.6} y1={crownY + t * B} y2={crownY + t * B} stroke="#4b5563" strokeWidth={1.4} vectorEffect={NS} />
          ))}
          <circle cx={0} cy={pinY} r={0.12 * B} fill={C.rod} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
          <circle cx={0} cy={pinY} r={0.06 * B} fill="#2b2f35" />
        </g>
        {/* Head, ports and valves */}
        <g {...tap('head', 'Cylinder head')}>
          <rect x={-B / 2 - g.wall} y={g.headTop} width={B + 2 * g.wall} height={g.yHead - g.headTop} fill={C.block} stroke={edge('head')} strokeWidth={width('head')} vectorEffect={NS} />
        </g>
        {([-1, 1] as const).map((side) => (
          <g key={side} {...tap(side < 0 ? 'intake' : 'exhaust', side < 0 ? 'Intake valve' : 'Exhaust valve')}>
            <path d={port(side)} fill="none" stroke={C.block} strokeWidth={0.32 * B} />
            <path d={port(side)} fill="none" stroke={C.cavity} strokeWidth={0.2 * B} />
          </g>
        ))}
        {flow(-1, liftI, true)}
        {flow(1, liftE, false)}
        <g {...tap('cam', 'Camshaft')}>
          <rect x={-B / 2 - g.wall + 0.04 * B} y={g.coverTop} width={B + 2 * g.wall - 0.08 * B} height={g.headTop - g.coverTop + 1} rx={0.08 * B} fill={C.cover} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
        </g>
        <g {...tap('intake', 'Intake valve')}>
          <Valve x0={-vx} lift={liftI} g={g} on={pick === 'intake'} />
        </g>
        <g {...tap('exhaust', 'Exhaust valve')}>
          <Valve x0={vx} lift={liftE} g={g} on={pick === 'exhaust'} />
        </g>
        <g {...tap('cam', 'Camshaft')}>
          {([-1, 1] as const).map((side) => (
            <g key={side} transform={`translate(${side * vx} ${g.camY}) rotate(${camTurn(cycle, side < 0 ? 'intake' : 'exhaust')})`}>
              <path d={toPath(cam)} fill={C.steel} stroke={edge('cam')} strokeWidth={width('cam')} vectorEffect={NS} />
              <circle r={0.045 * B} fill="#2b2f35" />
            </g>
          ))}
        </g>
        <g {...tap('spark', 'Spark plug')}>
          <SparkPlug x0={0} g={g} cycle={cycle} on={pick === 'spark'} />
        </g>
      </g>

      {labels ? (
        <>
          <Callouts items={callouts} X={X} Y={Y} left={X(-g.half) - 10} right={X(g.half) + 10} pick={pick} />
          <g pointerEvents="none" fontSize={11} fill="rgb(var(--b-ink-rgb) / 0.6)">
            {(
              [
                ['TDC', g.tdc],
                ['BDC', g.bdc],
              ] as const
            ).map(([t, y]) => (
              <g key={t}>
                <line x1={X(-B / 2 - g.wall) - 12} x2={X(B / 2)} y1={Y(y)} y2={Y(y)} stroke="rgb(var(--b-ink-rgb) / 0.45)" strokeDasharray="3 3" />
                <text x={X(-B / 2 - g.wall) - 15} y={Y(y) + 4} textAnchor="end">
                  {t}
                </text>
              </g>
            ))}
          </g>
          <text x={X(0)} y={Y(g.caseBottom) + 22} textAnchor="middle" fontSize={13} fill="rgb(var(--b-ink-rgb) / 0.8)" pointerEvents="none">
            Crank angle θ = {Math.round(theta)}° from the top
          </text>
          <text x={X(0)} y={Y(g.coverTop) - 10} textAnchor="middle" fontSize={13} fill={pick === 'spark' ? YELLOW : 'rgb(var(--b-ink-rgb) / 0.82)'} pointerEvents="none">
            Spark plug
          </text>
          <line x1={X(0)} x2={X(0)} y1={Y(g.coverTop) - 6} y2={Y(g.headTop - 0.27 * B)} stroke="rgb(var(--b-ink-rgb) / 0.35)" pointerEvents="none" />
        </>
      ) : null}
    </g>
  )
}

function FourEngine({ e, cycle, g, web, cam, labels, pick, tap, box }: PartsProps) {
  const { B, r } = g
  const xs = [-1.5, -0.5, 0.5, 1.5].map((i) => i * g.pitch)
  const lx = labels ? 118 : 16
  const k = Math.min((box.h - 110) / (g.bottom - g.top), (box.w - 2 * lx) / (2 * g.half4))
  const ox = box.x + box.w / 2
  const oy = box.y + 20 + (box.h - 110 - k * (g.bottom - g.top)) / 2 - k * g.top
  const X = (x: number) => ox + k * x
  const Y = (y: number) => oy + k * y
  const vx = 0.27 * B
  const cyl = xs.map((x0, c) => {
    const cyc = cycle - FIRING_OFFSET[c]
    const th = wrapDeg(cyc, 360)
    const pinY = -pinHeight(e, th)
    let lo = Infinity
    let hi = -Infinity
    const s = Math.sin(rad(th))
    const co = Math.cos(rad(th))
    for (const [px, py] of web) {
      const y = px * s + py * co
      lo = Math.min(lo, y)
      hi = Math.max(hi, y)
    }
    return { x0, cyc, th, pinY, crownY: pinY - g.cH, cpY: -r * co, web: [lo, hi] as P, st: strokeAt(cyc), liftI: valveLift(cyc, 'intake'), liftE: valveLift(cyc, 'exhaust') }
  })
  const camSpan = (turn: number): P => {
    let lo = Infinity
    let hi = -Infinity
    for (const [px, py] of cam) {
      const y = px * Math.sin(rad(turn)) + py * Math.cos(rad(turn))
      lo = Math.min(lo, y)
      hi = Math.max(hi, y)
    }
    return [lo, hi]
  }
  const edge = (id: string) => (pick === id ? YELLOW : C.dark)
  const width = (id: string) => (pick === id ? 2.5 : 1)
  const caseHalf = g.blockHalf4 + 0.06 * B

  const callouts: Callout[] = [
    { id: 'cam', text: 'Camshaft', at: [-g.blockHalf4 + 0.12 * B, g.camY], side: 'left' },
    { id: 'head', text: 'Cylinder head', at: [-g.blockHalf4, (g.headTop + g.yHead) / 2], side: 'left' },
    { id: 'cyl0', text: 'Piston', at: [xs[0] - B / 2 + 0.03 * B, cyl[0].crownY + 0.2 * B], side: 'left' },
    { id: 'crank', text: 'Crankshaft', at: [-g.journal, 0], side: 'left' },
    { id: 'spark', text: 'Spark plugs', at: [xs[3] + 0.045 * B, g.headTop - 0.12 * B], side: 'right' },
    { id: 'cyl3', text: 'Connecting rod', at: [xs[3] + 0.08 * B, (cyl[3].pinY + cyl[3].cpY) / 2], side: 'right' },
    { id: 'flywheel', text: 'Flywheel', at: [g.journal + 0.14 * B, g.flywheel * 0.55], side: 'right' },
  ]

  return (
    <g>
      <g transform={`translate(${ox} ${oy}) scale(${k})`} strokeLinejoin="round">
        <g {...tap('crank', 'Crankshaft')}>
          <rect x={-caseHalf} y={g.caseTop} width={2 * caseHalf} height={g.caseBottom - g.caseTop} rx={0.22 * B} fill={C.shell} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
          <rect x={-caseHalf + 0.08 * B} y={g.caseTop + 0.08 * B} width={2 * (caseHalf - 0.08 * B)} height={g.caseBottom - g.caseTop - 0.16 * B} rx={0.16 * B} fill={C.cavity} />
        </g>
        <rect x={-g.blockHalf4} y={g.yHead} width={2 * g.blockHalf4} height={g.linerBottom - g.yHead} fill={C.block} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
        {cyl.map((c, i) => (
          <g key={i} {...tap(`cyl${i}`, `Cylinder ${i + 1}`)}>
            <rect x={c.x0 - B / 2} y={g.yHead} width={B} height={g.linerBottom - g.yHead + 0.12 * B} fill={C.cavity} stroke={edge(`cyl${i}`)} strokeWidth={pick === `cyl${i}` ? 2.5 : 0} vectorEffect={NS} />
            <rect x={c.x0 - B / 2} y={g.yHead} width={B} height={c.crownY - g.yHead} fill={c.st.colour} opacity={gasOpacity(e, c.cyc)} />
          </g>
        ))}
        {/* Crankshaft seen from the side: journals, webs, crankpins */}
        <g {...tap('crank', 'Crankshaft')}>
          <rect x={-g.journal - 0.14 * B} y={-0.09 * B} width={2 * g.journal + 0.14 * B} height={0.18 * B} fill={C.steelDark} stroke={edge('crank')} strokeWidth={width('crank')} vectorEffect={NS} />
          <rect x={-g.journal - 0.14 * B} y={-0.3 * r} width={0.12 * B} height={0.6 * r} fill={C.steel} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
          {cyl.map((c, i) => (
            <g key={i}>
              {[-1, 1].map((sd) => (
                <rect
                  key={sd}
                  x={c.x0 + sd * 0.33 * B - 0.05 * B}
                  y={c.web[0]}
                  width={0.1 * B}
                  height={Math.max(0.02 * B, c.web[1] - c.web[0])}
                  fill={C.steel}
                  stroke={edge('crank')}
                  strokeWidth={width('crank')}
                  vectorEffect={NS}
                />
              ))}
              <rect x={c.x0 - 0.28 * B} y={c.cpY - 0.1 * B} width={0.56 * B} height={0.2 * B} fill={C.steelDark} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
            </g>
          ))}
        </g>
        <g {...tap('flywheel', 'Flywheel')}>
          <rect
            x={g.journal}
            y={-g.flywheel}
            width={0.16 * B}
            height={2 * g.flywheel}
            rx={0.04 * B}
            fill={C.steelDark}
            stroke={edge('flywheel')}
            strokeWidth={width('flywheel')}
            vectorEffect={NS}
          />
        </g>
        {cyl.map((c, i) => (
          <g key={i} {...tap(`cyl${i}`, `Cylinder ${i + 1}`)}>
            <rect x={c.x0 - 0.08 * B} y={c.pinY} width={0.16 * B} height={c.cpY - c.pinY} fill={C.rod} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
            <rect x={c.x0 - 0.17 * B} y={c.cpY - 0.17 * B} width={0.34 * B} height={0.34 * B} rx={0.06 * B} fill={C.rod} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
            <rect x={c.x0 - B / 2 + 0.6} y={c.crownY} width={B - 1.2} height={g.cH + g.skirt} rx={0.02 * B} fill={C.alu} stroke={edge(`cyl${i}`)} strokeWidth={width(`cyl${i}`)} vectorEffect={NS} />
            {[0.07, 0.12, 0.17].map((t) => (
              <line key={t} x1={c.x0 - B / 2 + 0.6} x2={c.x0 + B / 2 - 0.6} y1={c.crownY + t * B} y2={c.crownY + t * B} stroke="#4b5563" strokeWidth={1.4} vectorEffect={NS} />
            ))}
            <rect x={c.x0 - 0.36 * B} y={c.pinY - 0.06 * B} width={0.72 * B} height={0.12 * B} rx={0.06 * B} fill={C.rod} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
          </g>
        ))}
        <g {...tap('head', 'Cylinder head')}>
          <rect x={-g.blockHalf4} y={g.headTop} width={2 * g.blockHalf4} height={g.yHead - g.headTop} fill={C.block} stroke={edge('head')} strokeWidth={width('head')} vectorEffect={NS} />
        </g>
        <g {...tap('cam', 'Camshaft')}>
          <rect x={-g.blockHalf4 + 0.04 * B} y={g.coverTop} width={2 * g.blockHalf4 - 0.08 * B} height={g.headTop - g.coverTop + 1} rx={0.08 * B} fill={C.cover} stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
        </g>
        {cyl.map((c, i) => (
          <g key={i}>
            <g {...tap('intake', 'Intake valve')}>
              <Valve x0={c.x0 - vx} lift={c.liftI} g={g} on={pick === 'intake'} />
            </g>
            <g {...tap('exhaust', 'Exhaust valve')}>
              <Valve x0={c.x0 + vx} lift={c.liftE} g={g} on={pick === 'exhaust'} />
            </g>
          </g>
        ))}
        <g {...tap('cam', 'Camshaft')}>
          <rect x={-g.blockHalf4 + 0.12 * B} y={g.camY - 0.05 * B} width={2 * g.blockHalf4 - 0.24 * B} height={0.1 * B} fill={C.steelDark} stroke={edge('cam')} strokeWidth={width('cam')} vectorEffect={NS} />
          {cyl.flatMap((c, i) =>
            (['intake', 'exhaust'] as const).map((which) => {
              const [lo, hi] = camSpan(camTurn(c.cyc, which))
              return (
                <rect
                  key={`${i}${which}`}
                  x={c.x0 + (which === 'intake' ? -vx : vx) - 0.07 * B}
                  y={g.camY + lo}
                  width={0.14 * B}
                  height={hi - lo}
                  rx={0.02 * B}
                  fill={C.steel}
                  stroke={edge('cam')}
                  strokeWidth={width('cam')}
                  vectorEffect={NS}
                />
              )
            }),
          )}
        </g>
        {cyl.map((c, i) => (
          <g key={i} {...tap('spark', 'Spark plug')}>
            <SparkPlug x0={c.x0} g={g} cycle={c.cyc} on={pick === 'spark'} />
          </g>
        ))}
      </g>

      {cyl.map((c, i) => (
        <g key={i} pointerEvents="none">
          <text x={X(c.x0)} y={Y(g.caseBottom) + 20} textAnchor="middle" fontSize={15} fontWeight={700} fill={pick === `cyl${i}` ? YELLOW : 'rgb(var(--b-ink-rgb) / 0.9)'}>
            {i + 1}
          </text>
          <text x={X(c.x0)} y={Y(g.caseBottom) + 38} textAnchor="middle" fontSize={13} fontWeight={600} fill={c.st.colour}>
            {c.st.name}
          </text>
        </g>
      ))}
      {labels ? <Callouts items={callouts} X={X} Y={Y} left={X(-g.half4) - 10} right={X(g.half4) + 10} pick={pick} /> : null}
    </g>
  )
}

/** The timing belt: the crank drives the camshaft at half speed. */
function TimingInset({ cycle, box, pick, tap }: { cycle: number; box: Box; pick: string | null; tap: Tap }) {
  const N1 = 18
  const N2 = 36
  const shapes = useMemo(() => ({ crank: gearPath(1, N1, false), cam: gearPath(1, N2, true) }), [])
  const r1 = N1 / 2
  const r2 = N2 / 2
  const D = r1 + r2 + 10
  const s = Math.max(1, Math.min((box.h - 64) / (D + r1 + r2 + 3), (box.w - 230) / (2 * r2 + 3)))
  const cx = box.x + 16 + (r2 + 1.5) * s
  const c2: P = [cx, box.y + 32 + (r2 + 1.5) * s]
  const c1: P = [cx, c2[1] + D * s]
  const belt = beltPath(c1, r1 * s, c2, r2 * s)
  const travel = rad(cycle) * r1 * s
  // A whole number of teeth pass in one 720° cycle, so the belt never jumps when the cycle starts again.
  const pitch = ((4 * Math.PI * r1) / 57) * s
  const on = pick === 'belt'
  const tx = cx + (r2 + 4) * s
  return (
    <g {...tap('belt', 'Timing belt')}>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={6} fill="var(--b-field)" stroke={on ? YELLOW : 'rgb(var(--b-ink-rgb) / 0.08)'} />
      <text x={box.x + 12} y={box.y + 18} fontSize={11} fontWeight={600} letterSpacing={1} fill="rgb(var(--b-ink-rgb) / 0.5)">
        TIMING BELT, 2 : 1
      </text>
      {(
        [
          ['crank', c1, cycle, r1],
          ['cam', c2, cycle / 2, r2],
        ] as const
      ).map(([key, c, turn, rr]) => (
        <g key={key}>
          <g transform={`translate(${c[0]} ${c[1]}) scale(${s}) rotate(${turn})`}>
            <path d={shapes[key]} fill={key === 'crank' ? GEAR_COLOUR.driver : GEAR_COLOUR.driven} fillRule="evenodd" stroke={C.dark} strokeWidth={1} vectorEffect={NS} />
            <circle cy={-rr * 0.55} r={1.1} fill="#fafafa" stroke={C.dark} strokeWidth={0.8} vectorEffect={NS} />
          </g>
          <path d={`M${c[0]} ${c[1] - (rr + 1.4) * s - 1}l-5 -8h10z`} fill={YELLOW} />
        </g>
      ))}
      <path d={belt} fill="none" stroke="#2a2e35" strokeWidth={Math.max(4, 1.4 * s)} strokeLinejoin="round" />
      <path d={belt} fill="none" stroke="#9ca3af" strokeWidth={Math.max(2, 0.8 * s)} strokeDasharray={`${0.8 * s} ${pitch - 0.8 * s}`} strokeDashoffset={-travel} />
      <text x={tx} y={c2[1] - 4} fontSize={13} fill="rgb(var(--b-ink-rgb) / 0.85)">
        Cam sprocket, {N2} teeth
      </text>
      <text x={tx} y={c2[1] + 14} fontSize={12} fill="rgb(var(--b-ink-rgb) / 0.55)">
        {num(wrapDeg(cycle / 2, 360), 0)}°, half the crank's speed
      </text>
      <text x={tx} y={c1[1] - 4} fontSize={13} fill="rgb(var(--b-ink-rgb) / 0.85)">
        Crank sprocket, {N1} teeth
      </text>
      <text x={tx} y={c1[1] + 14} fontSize={12} fill="rgb(var(--b-ink-rgb) / 0.55)">
        {num(wrapDeg(cycle, 360), 0)}°
      </text>
      <text x={box.x + 12} y={box.y + box.h - 10} fontSize={12} fill="rgb(var(--b-ink-rgb) / 0.55)">
        {N2} ÷ {N1} = 2: each valve opens once every two turns
      </text>
    </g>
  )
}

/** A belt round two wheels, drawn clockwise so its dashes can move with it. */
function beltPath(c1: P, r1: number, c2: P, r2: number) {
  const dx = c2[0] - c1[0]
  const dy = c2[1] - c1[1]
  const D = Math.hypot(dx, dy)
  const u: P = [dx / D, dy / D]
  const n: P = [-u[1], u[0]]
  const sb = (r2 - r1) / D
  const cb = Math.sqrt(1 - sb * sb)
  const wA: P = [u[0] * sb + n[0] * cb, u[1] * sb + n[1] * cb]
  const wB: P = [u[0] * sb - n[0] * cb, u[1] * sb - n[1] * cb]
  const at = (c: P, r: number, wv: P): P => [c[0] - r * wv[0], c[1] - r * wv[1]]
  const t1A = at(c1, r1, wA)
  const t2A = at(c2, r2, wA)
  const t1B = at(c1, r1, wB)
  const t2B = at(c2, r2, wB)
  const angle = (c: P, p: P) => Math.atan2(p[1] - c[1], p[0] - c[0])
  const arc = (c: P, r: number, from: P, to: P) => {
    const a0 = angle(c, from)
    let a1 = angle(c, to)
    while (a1 <= a0) a1 += Math.PI * 2
    const pts: P[] = []
    for (let i = 1; i <= 24; i++) {
      const a = a0 + ((a1 - a0) * i) / 24
      pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)])
    }
    return pts
  }
  const pts: P[] = [t1A, t2A, ...arc(c2, r2, t2A, t2B), t1B, ...arc(c1, r1, t1B, t1A)]
  return toPath(pts)
}

function ticks(lo: number, hi: number, n = 4) {
  const span = hi - lo || 1
  const mag = 10 ** Math.floor(Math.log10(span / n))
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => span / s <= n) ?? 10 * mag
  const out: number[] = []
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v / step) * step)
  return out
}

function valueAt(e: Engine, mode: Chart, a: number) {
  if (mode === 'piston') return pistonDrop(e, a)
  if (mode === 'pressure') return cylinderPressure(e, a)
  return totalTorque(e, a)
}

function EngineChart({ e, cycle, box, mode }: { e: Engine; cycle: number; box: Box; mode: Chart }) {
  const data = useMemo(() => {
    if (mode === 'strokes') return null
    if (mode === 'pv') {
      const segs = STROKES.map((st, i) => {
        const pts: P[] = []
        if (i === 2) pts.push([cylinderVolume(e, 360), cylinderPressure(e, 359.999)])
        if (i === 3) pts.push([cylinderVolume(e, 540), cylinderPressure(e, 539.999)])
        for (let a = st.from; a <= st.from + 180; a += 2) pts.push([cylinderVolume(e, a), cylinderPressure(e, Math.min(a, st.from + 179.999))])
        return { colour: st.colour, pts }
      })
      const xs = segs.flatMap((s) => s.pts.map((p) => p[0]))
      const ys = segs.flatMap((s) => s.pts.map((p) => p[1]))
      return { segs, x: [0, Math.max(...xs) * 1.05] as P, y: [0, Math.max(...ys) * 1.06] as P, flip: false, mean: null as number | null }
    }
    const pts: P[] = []
    for (let a = 0; a <= 720; a += 2) pts.push([a, valueAt(e, mode, a)])
    if (mode === 'pressure') pts.splice(180, 0, [359.99, cylinderPressure(e, 359.99)])
    const ys = pts.map((p) => p[1])
    let y: P = [Math.min(0, ...ys), Math.max(...ys)]
    if (mode === 'piston') y = [0, e.stroke]
    const pad = (y[1] - y[0]) * 0.08
    if (mode !== 'piston') y = [y[0] < 0 ? y[0] - pad : 0, y[1] + pad]
    const mean = mode === 'torque' ? (cycleWork(e) * e.cylinders) / (4 * Math.PI) : null
    return { segs: [{ colour: '#e5e7eb', pts }], x: [0, 720] as P, y, flip: mode === 'piston', mean }
  }, [e, mode])

  const L = box.x + 50
  const R = box.x + box.w - 14
  const T = box.y + 34
  const Bt = box.y + box.h - 34
  const a = wrapDeg(cycle, 720)
  const title =
    mode === 'strokes'
      ? e.cylinders === 1
        ? 'The four strokes, one after another'
        : 'What each cylinder is doing'
      : mode === 'piston'
        ? 'Piston distance below the top (mm)'
        : mode === 'pressure'
          ? `Pressure in ${e.cylinders === 1 ? 'the cylinder' : 'cylinder 1'} (bar)`
          : mode === 'torque'
            ? 'Turning effort on the crankshaft (N·m)'
            : `p–V diagram${e.cylinders === 1 ? '' : ', cylinder 1'}: the loop's area is the work`

  const frame = (
    <>
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={6} fill="var(--b-field)" stroke="rgb(var(--b-ink-rgb) / 0.08)" />
      <text x={box.x + 12} y={box.y + 20} fontSize={13} fontWeight={600} fill="rgb(var(--b-ink-rgb) / 0.8)">
        {title}
      </text>
    </>
  )
  const angleAxis = (
    <g fontSize={11} fill="rgb(var(--b-ink-rgb) / 0.55)">
      {[0, 180, 360, 540, 720].map((v) => {
        const x = L + ((R - L) * v) / 720
        return (
          <g key={v}>
            <line x1={x} x2={x} y1={T} y2={Bt} stroke="rgb(var(--b-ink-rgb) / 0.08)" />
            <text x={x} y={Bt + 14} textAnchor="middle">
              {v}°
            </text>
            <text x={x} y={Bt + 27} textAnchor="middle" fill="rgb(var(--b-ink-rgb) / 0.4)">
              {v % 360 === 0 ? 'TDC' : 'BDC'}
            </text>
          </g>
        )
      })}
    </g>
  )
  const cursorX = L + ((R - L) * a) / 720

  if (mode === 'strokes' || !data) {
    const rows = e.cylinders
    const rh = Math.min(40, (Bt - T) / rows)
    return (
      <g pointerEvents="none">
        {frame}
        {angleAxis}
        {Array.from({ length: rows }, (_, c) => {
          const y = T + c * rh + (Bt - T - rows * rh) / 2
          const off = FIRING_OFFSET[c]
          const spark = L + ((R - L) * wrapDeg(360 + off, 720)) / 720
          return (
            <g key={c}>
              <text x={L - 8} y={y + rh / 2 + 4} textAnchor="end" fontSize={12} fill="rgb(var(--b-ink-rgb) / 0.7)">
                {rows === 1 ? '' : `Cyl ${c + 1}`}
              </text>
              {[0, 1, 2, 3].map((j) => {
                const st = strokeAt(180 * j + 90 - off)
                const x = L + ((R - L) * j) / 4
                return (
                  <g key={j}>
                    <rect x={x + 1} y={y + 2} width={(R - L) / 4 - 2} height={rh - 4} rx={3} fill={st.colour} opacity={0.75} />
                    {(R - L) / 4 > 76 ? (
                      <text x={x + (R - L) / 8} y={y + rh / 2 + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill="#111">
                        {st.name}
                      </text>
                    ) : null}
                  </g>
                )
              })}
              <path d={`M${spark} ${y + 1}l-5 -7h10z`} fill={YELLOW} stroke={C.dark} />
            </g>
          )
        })}
        <line x1={cursorX} x2={cursorX} y1={T - 4} y2={Bt} stroke="#fff" strokeWidth={2} />
      </g>
    )
  }

  const sx = (v: number) => L + ((R - L) * (v - data.x[0])) / (data.x[1] - data.x[0])
  const sy = (v: number) => (data.flip ? T + ((Bt - T) * (v - data.y[0])) / (data.y[1] - data.y[0]) : Bt - ((Bt - T) * (v - data.y[0])) / (data.y[1] - data.y[0]))
  const line = (pts: P[]) => 'M' + pts.map((p) => `${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('L')
  const cursor: P =
    mode === 'pv' ? [cylinderVolume(e, a), cylinderPressure(e, a)] : [a, valueAt(e, mode, a)]
  const yTicks = ticks(data.y[0], data.y[1])

  return (
    <g pointerEvents="none">
      {frame}
      {mode === 'pv' ? null : STROKES.map((st, i) => <rect key={i} x={sx(st.from)} y={T} width={sx(st.from + 180) - sx(st.from)} height={Bt - T} fill={st.colour} opacity={0.1} />)}
      {mode === 'pv' ? (
        <g fontSize={11} fill="rgb(var(--b-ink-rgb) / 0.55)">
          {ticks(data.x[0], data.x[1]).map((v) => (
            <text key={v} x={sx(v)} y={Bt + 14} textAnchor="middle">
              {num(v, 0)}
            </text>
          ))}
          <text x={R} y={Bt + 28} textAnchor="end">
            volume, cm³
          </text>
        </g>
      ) : (
        angleAxis
      )}
      <g fontSize={11} fill="rgb(var(--b-ink-rgb) / 0.55)">
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={L} x2={R} y1={sy(v)} y2={sy(v)} stroke="rgb(var(--b-ink-rgb) / 0.08)" />
            <text x={L - 6} y={sy(v) + 4} textAnchor="end">
              {num(v, 0)}
            </text>
          </g>
        ))}
      </g>
      {data.y[0] < 0 ? <line x1={L} x2={R} y1={sy(0)} y2={sy(0)} stroke="rgb(var(--b-ink-rgb) / 0.35)" /> : null}
      {data.mean !== null ? (
        <>
          <line x1={L} x2={R} y1={sy(data.mean)} y2={sy(data.mean)} stroke={YELLOW} strokeDasharray="6 4" />
          <text x={R - 4} y={sy(data.mean) - 5} textAnchor="end" fontSize={11} fill={YELLOW}>
            average {num(data.mean, 1)} N·m
          </text>
        </>
      ) : null}
      {data.segs.map((s, i) => (
        <path key={i} d={line(s.pts)} fill="none" stroke={s.colour} strokeWidth={2} strokeLinejoin="round" />
      ))}
      {mode === 'pv' ? null : <line x1={cursorX} x2={cursorX} y1={T} y2={Bt} stroke="rgb(var(--b-ink-rgb) / 0.5)" />}
      <circle cx={sx(cursor[0])} cy={sy(cursor[1])} r={5.5} fill={YELLOW} stroke={C.dark} strokeWidth={1.5} />
    </g>
  )
}

/* ---------- Engine numbers ---------- */

function xWorking(e: Engine, m: Moment) {
  const r = e.stroke / 2
  const t = Math.round(m.theta)
  return `x = r(1 − cos θ) + l − √(l² − r² sin²θ) = ${num(r, 1)}(1 − cos ${t}°) + ${e.rod} − √(${e.rod}² − ${num(r, 1)}² sin²${t}°)`
}

function nowLines(e: Engine, m: Moment): Line[] {
  const r = e.stroke / 2
  const A = engineSizes(e).area
  const omega = (2 * Math.PI * e.rpm) / 60
  const phiDeg = (m.phi * 180) / Math.PI
  return [
    { label: 'Crank angle θ', value: `${Math.round(m.theta)}° (${Math.round(m.cycle)}° of 720°)`, working: `${m.st.name} stroke` },
    { label: 'Piston below the top', value: `${num(m.x, 1)} mm`, working: xWorking(e, m) },
    {
      label: `Piston speed at ${num(e.rpm, 0)} rpm`,
      value: `${num(Math.abs(m.v), 2)} m/s ${Math.abs(m.v) < 0.01 ? '(stopped for an instant)' : m.v > 0 ? 'down' : 'up'}`,
      working: `v = rω(sin θ + r sin 2θ ÷ 2√(l² − r² sin²θ)), ω = 2π × ${num(e.rpm, 0)} ÷ 60 = ${num(omega, 1)} rad/s`,
    },
    { label: 'Gas volume', value: `${num(m.V, 1)} cm³`, working: `V = Vc + A x = ${num(engineSizes(e).clearance, 1)} + ${num(A, 0)} × ${num(m.x, 1)} ÷ 1000` },
    { label: 'Gas pressure', value: `${num(m.p, 1)} bar`, working: pressureWhy(m) },
    { label: 'Force on the piston', value: `${num(m.F, 0)} N`, working: `F = (p − 1) × 0.1 × A = (${num(m.p, 1)} − 1) × 0.1 × ${num(A, 0)} mm²  (1 bar = 0.1 N/mm²)` },
    {
      label: 'Turning effort (torque)',
      value: `${num(m.T, 1)} N·m`,
      working: `T = F r sin(θ + φ) ÷ cos φ = ${num(m.F, 0)} × ${num(r / 1000, 4)} × sin(${Math.round(m.theta)}° + ${num(phiDeg, 1)}°) ÷ cos ${num(phiDeg, 1)}°${m.T < -0.5 ? '. Negative: the flywheel is pushing the piston.' : ''}`,
    },
  ]
}

function pressureWhy(m: Moment) {
  switch (m.st.name) {
    case 'Intake':
      return 'A little under the air outside (1 bar): the piston is sucking.'
    case 'Compression':
      return 'pV^γ stays the same as it is squeezed: p = p₁(V₁ ÷ V)^1.4'
    case 'Power':
      return 'The burning gas peaks at the top, then falls as it pushes the piston: p = p₃(V₃ ÷ V)^1.4'
    default:
      return 'Just above the air outside, as the burnt gas is pushed out.'
  }
}

function sizeLines(e: Engine, s: ReturnType<typeof engineSizes>, work: number): Line[] {
  const imep = (work * 10) / s.swept
  const power = (work * e.rpm * e.cylinders) / 120 / 1000
  return [
    { label: 'Swept volume, one cylinder', value: `${num(s.swept, 1)} cm³`, working: `Vs = π/4 × B² × S = π/4 × ${e.bore}² × ${e.stroke} ÷ 1000` },
    { label: 'Clearance volume', value: `${num(s.clearance, 1)} cm³`, working: `Vc = Vs ÷ (r − 1) = ${num(s.swept, 1)} ÷ ${num(e.cr - 1, 1)}` },
    {
      label: 'Engine size',
      value: `${num(s.capacity, 0)} cm³ (${num(s.capacity / 1000, 2)} litres)`,
      working: e.cylinders === 1 ? 'One cylinder: the swept volume.' : `4 × ${num(s.swept, 1)}`,
    },
    { label: 'Compression ratio', value: `${num(e.cr, 1)} : 1`, working: `r = (Vs + Vc) ÷ Vc = (${num(s.swept, 1)} + ${num(s.clearance, 1)}) ÷ ${num(s.clearance, 1)}` },
    { label: 'Mean piston speed', value: `${num(s.meanSpeed, 2)} m/s`, working: `2SN ÷ 60 = 2 × ${num(e.stroke / 1000, 3)} × ${num(e.rpm, 0)} ÷ 60` },
    { label: 'Power strokes', value: `${num(s.powerStrokes, 0)} a minute`, working: `N ÷ 2 × cylinders = ${num(e.rpm, 0)} ÷ 2 × ${e.cylinders}: each cylinder fires once every two turns` },
    { label: 'Best possible efficiency', value: `${num(s.efficiency * 100, 1)} %`, working: `η = 1 − 1 ÷ r^(γ − 1) = 1 − 1 ÷ ${num(e.cr, 1)}^0.4 (the ideal Otto cycle, γ = 1.4)` },
    { label: 'Work from the gas each cycle', value: `${num(work, 0)} J per cylinder`, working: `W = ∮p dV, the area of the p–V loop` },
    { label: 'Mean effective pressure', value: `${num(imep, 2)} bar`, working: `W ÷ Vs = ${num(work, 0)} J ÷ ${num(s.swept, 1)} cm³` },
    {
      label: 'Power from the gas',
      value: `${num(power, 1)} kW`,
      working: `P = W × N ÷ 120 × cylinders = ${num(work, 0)} × ${num(e.rpm, 0)} ÷ 120 × ${e.cylinders}. Friction and heat take some of this before the flywheel.`,
    },
  ]
}

function engineInfo(id: string, e: Engine, cycle: number): Info | null {
  const s = engineSizes(e)
  const m = momentOf(e, cycle)
  const r = e.stroke / 2
  const phiDeg = (m.phi * 180) / Math.PI
  if (id.startsWith('cyl')) {
    const c = Number(id.slice(3))
    const mc = momentOf(e, cycle - FIRING_OFFSET[c])
    return {
      title: `Cylinder ${c + 1}`,
      what: `${mc.st.name} stroke. ${mc.st.what}`,
      lines: [
        { label: 'Its crank angle', value: `${Math.round(mc.theta)}° (${Math.round(mc.cycle)}° of its 720° cycle)`, working: `Cylinder 1's angle − ${FIRING_OFFSET[c]}°: firing order 1-3-4-2` },
        { label: 'Piston below the top', value: `${num(mc.x, 1)} mm` },
        { label: 'Gas pressure', value: `${num(mc.p, 1)} bar` },
        { label: 'Force on the piston', value: `${num(mc.F, 0)} N`, working: `F = (p − 1) × 0.1 × A` },
        { label: 'Its turning effort', value: `${num(mc.T, 1)} N·m` },
        { label: 'All four together', value: `${num(totalTorque(e, cycle), 1)} N·m` },
      ],
    }
  }
  switch (id) {
    case 'piston':
      return {
        title: 'Piston',
        what: 'Slides up and down in the cylinder. The gas pushes on its crown; the rings round it seal the gas in.',
        lines: [
          { label: 'Crown area', value: `${num(s.area, 0)} mm²`, working: `A = πB² ÷ 4 = π × ${e.bore}² ÷ 4` },
          { label: 'Below the top', value: `${num(m.x, 1)} mm`, working: xWorking(e, m) },
          { label: 'Speed', value: Math.abs(m.v) < 0.01 ? '0 m/s: stopped for an instant' : `${num(Math.abs(m.v), 2)} m/s ${m.v > 0 ? 'down' : 'up'}` },
          { label: 'Gas pressure', value: `${num(m.p, 1)} bar` },
          { label: 'Force from the gas', value: `${num(m.F, 0)} N`, working: `F = (p − 1) × 0.1 × A = (${num(m.p, 1)} − 1) × 0.1 × ${num(s.area, 0)}` },
        ],
      }
    case 'rod':
      return {
        title: 'Connecting rod',
        what: 'Joins the piston to the crank. It turns the piston’s up-and-down into the crank’s round-and-round.',
        lines: [
          { label: 'Length', value: `${e.rod} mm` },
          { label: 'Crank radius', value: `${num(r, 1)} mm`, working: `r = S ÷ 2 = ${e.stroke} ÷ 2` },
          { label: 'Rod ratio', value: num(e.rod / r, 2), working: `l ÷ r. Longer rods tilt less and wear the cylinder less.` },
          { label: 'Tilt right now', value: `${num(phiDeg, 1)}°`, working: `φ = sin⁻¹(r sin θ ÷ l) = sin⁻¹(${num(r, 1)} × sin ${Math.round(m.theta)}° ÷ ${e.rod})` },
          { label: 'Push along the rod', value: `${num(m.F / Math.cos(m.phi), 0)} N`, working: `F ÷ cos φ = ${num(m.F, 0)} ÷ cos ${num(phiDeg, 1)}°` },
        ],
      }
    case 'crank':
    case 'flywheel': {
      const mean = (cycleWork(e) * e.cylinders) / (4 * Math.PI)
      const omega = (2 * Math.PI * e.rpm) / 60
      return {
        title: id === 'crank' ? 'Crankshaft' : 'Flywheel',
        what:
          id === 'crank'
            ? 'Turned by the rod. The counterweight opposite the crankpin balances it. A heavy flywheel on its end stores energy from the power stroke to carry it through the other three.'
            : 'A heavy wheel on the crankshaft. It stores energy from each power stroke (½Iω²) and gives it back through the other strokes, so the engine turns smoothly.',
        lines: [
          { label: 'Crank angle θ', value: `${Math.round(m.theta)}°` },
          {
            label: e.cylinders === 1 ? 'Turning effort now' : 'Turning effort now, all four',
            value: `${num(totalTorque(e, cycle), 1)} N·m`,
            working: e.cylinders === 1 ? `T = F r sin(θ + φ) ÷ cos φ = ${num(m.F, 0)} × ${num(r / 1000, 4)} × sin(${Math.round(m.theta)}° + ${num(phiDeg, 1)}°) ÷ cos ${num(phiDeg, 1)}°` : 'The sum of the four cylinders.',
          },
          { label: 'Average torque', value: `${num(mean, 1)} N·m`, working: `W × cylinders ÷ 4π (one cycle is two turns, 4π radians)` },
          { label: 'Speed', value: `${num(e.rpm, 0)} rpm`, working: `ω = 2πN ÷ 60 = ${num(omega, 1)} rad/s` },
          { label: 'Power', value: `${num((mean * omega) / 1000, 1)} kW`, working: `P = Tω = ${num(mean, 1)} × ${num(omega, 1)}` },
        ],
        hint: 'Try the Torque graph: with one cylinder the push comes in one burst every two turns.',
      }
    }
    case 'intake':
    case 'exhaust': {
      const lift = valveLift(cycle, id)
      return {
        title: id === 'intake' ? 'Intake valve' : 'Exhaust valve',
        what:
          id === 'intake'
            ? 'Opens to let fuel and air in on the intake stroke. Its cam pushes it open and the spring shuts it.'
            : 'Opens to let the burnt gas out on the exhaust stroke. Its cam pushes it open and the spring shuts it.',
        lines: [
          { label: 'Right now', value: lift > 0 ? `Open ${num(lift * 100, 0)} %` : 'Shut' },
          { label: 'Lift', value: `${num(lift * 0.1 * e.bore, 1)} mm of ${num(0.1 * e.bore, 1)} mm` },
          {
            label: 'Timing',
            value: id === 'intake' ? '10° before TDC to 20° after BDC' : '20° before BDC to 10° after TDC',
            working: 'Opening a little early and shutting a little late lets the gas keep flowing. Near the top both are open: valve overlap.',
          },
          { label: 'Opens', value: `once every 2 turns: ${num(e.rpm / 2, 0)} times a minute` },
        ],
      }
    }
    case 'cam':
      return {
        title: 'Camshaft',
        what: 'Its egg-shaped cams push each valve open at the right moment. The timing belt turns it at half the crank’s speed, because each valve opens once every two turns.',
        lines: [
          { label: 'Speed', value: `${num(e.rpm / 2, 0)} rpm`, working: `N ÷ 2 = ${num(e.rpm, 0)} ÷ 2` },
          { label: 'Angle now', value: `${Math.round(wrapDeg(cycle / 2, 360))}°`, working: `half of ${Math.round(m.cycle)}°` },
          { label: 'Cam lift', value: `${num(0.1 * e.bore, 1)} mm`, working: 'How far the lobe stands above the base circle' },
        ],
      }
    case 'spark':
      return {
        title: 'Spark plug',
        what: 'Sparks just before the piston reaches the top of the compression stroke and lights the squeezed fuel and air.',
        lines: [
          { label: 'Sparks', value: `once every 2 turns: ${num(e.rpm / 2, 0)} a minute` },
          { label: 'Pressure before the spark', value: `${num(cylinderPressure(e, 359.9), 1)} bar`, working: `0.95 × r^1.4 = 0.95 × ${num(e.cr, 1)}^1.4` },
          { label: 'Pressure after burning', value: `${num(cylinderPressure(e, 360), 1)} bar` },
        ],
        hint: 'A diesel has no spark plug: it squeezes air so hard (about 18 : 1) that the fuel lights by itself.',
      }
    case 'cylinder':
      return {
        title: 'Cylinder',
        what: 'The tube the piston slides in. Its bore and the piston’s stroke set the engine’s size.',
        lines: [
          { label: 'Bore and stroke', value: `${e.bore} mm × ${e.stroke} mm`, working: e.bore > e.stroke ? 'Bore bigger than stroke: "over-square", likes high speeds.' : e.bore < e.stroke ? 'Stroke longer than bore: "under-square", strong at low speeds.' : 'Bore equals stroke: "square".' },
          { label: 'Swept volume', value: `${num(s.swept, 1)} cm³`, working: `Vs = π/4 × ${e.bore}² × ${e.stroke} ÷ 1000` },
          { label: 'Clearance volume', value: `${num(s.clearance, 1)} cm³`, working: `Vc = Vs ÷ (r − 1)` },
          { label: 'Gas volume now', value: `${num(m.V, 1)} cm³` },
          { label: 'Compression ratio', value: `${num(e.cr, 1)} : 1`, working: '(Vs + Vc) ÷ Vc' },
        ],
      }
    case 'head':
      return {
        title: 'Cylinder head',
        what: 'Closes the top of the cylinder. It holds the valves and the spark plug; the small space under it at the top is the combustion chamber.',
        lines: [
          { label: 'Combustion chamber', value: `${num(s.clearance, 1)} cm³`, working: 'The clearance volume: where the gas is squeezed to' },
          { label: 'Peak pressure it holds', value: `${num(cylinderPressure(e, 360), 1)} bar` },
        ],
      }
    case 'belt':
      return {
        title: 'Timing belt',
        what: 'Links the crankshaft to the camshaft so the valves open at the right moment. Toothed so it can never slip.',
        lines: [
          { label: 'Ratio', value: '2 : 1', working: '36 teeth ÷ 18 teeth' },
          { label: 'Camshaft speed', value: `${num(e.rpm / 2, 0)} rpm`, working: `${num(e.rpm, 0)} × 18 ÷ 36` },
        ],
        hint: 'The yellow marks line up with the white dots at the start of the intake stroke.',
      }
  }
  return null
}
