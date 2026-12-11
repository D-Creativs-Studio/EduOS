// Drawn circles as a working machine: gears that mesh, gears on one shaft,
// pulleys with belts and sprockets with chains. A Run button, live speeds and
// directions, and the speed worked out step by step for students to follow.
import { AlertTriangle, Pause, Play, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { beltShape, buildTrain, gearPath, pathTo, rpm } from './gears'
import type { Belt, DrawnCircle, Gear, LinkKind, Train } from './gears'

const TAU = Math.PI * 2
const DRIVER = '#facc15'
const DRIVEN = '#38bdf8'
const LOOSE = '#9ca3af'

const turnWord = (ratio: number) => (ratio > 0 ? 'clockwise' : 'anticlockwise')
const turnMark = (ratio: number) => (ratio > 0 ? '↻' : '↺')
/** What tapping a belt changes it to. */
const NEXT_KIND: Record<string, LinkKind> = { belt: 'crossed', crossed: 'chain', chain: 'belt' }
const KIND_NAME: Record<LinkKind, string> = { mesh: 'meshing', shaft: 'shaft', belt: 'Belt', crossed: 'Crossed belt', chain: 'Chain' }

export function GearView({ circles, belts, onClose }: { circles: DrawnCircle[]; belts: Belt[]; onClose: () => void }) {
  const [driverId, setDriverId] = useState<number | null>(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(20)
  /** Belt kinds the teacher picked, by `a-b` circle ids. */
  const [kinds, setKinds] = useState<Record<string, LinkKind>>({})
  /** How far the driver has turned, in radians. */
  const [turned, setTurned] = useState(0)

  const joins = useMemo(
    () => belts.map((b) => ({ a: b.a, b: b.b, kind: kinds[`${b.a}-${b.b}`] ?? (b.crossed ? ('crossed' as const) : ('belt' as const)) })),
    [belts, kinds],
  )
  const train = useMemo(() => buildTrain(circles, joins, driverId), [circles, joins, driverId])
  const canRun = train.gears.length > 0 && !train.jam

  useEffect(() => {
    if (!running || !canRun) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      // Reduced motion: a quarter of the speed, still clearly turning.
      setTurned((t) => (t + ((speed * TAU) / 60) * dt * (reduced ? 0.25 : 1)) % (TAU * 1000))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [running, canRun, speed])

  const { gears, links, m } = train
  const driver = gears[train.driver]
  const joinedBy = (i: number, ...ks: LinkKind[]) => links.some((l) => (l.a === i || l.b === i) && ks.includes(l.kind))
  // A wheel with only belts on it is a smooth pulley; anything else has teeth.
  const pulley = (i: number) => joinedBy(i, 'belt', 'crossed') && !joinedBy(i, 'mesh', 'chain')
  const shapes = useMemo(() => new Map(train.gears.map((g) => [g.id, gearPath(train.m, g.N)])), [train])
  // Biggest first, so a small gear on the same shaft sits on top of its partner.
  const drawOrder = gears.map((_, i) => i).sort((a, b) => gears[b].pitchR - gears[a].pitchR)
  /** For gears sharing a shaft: the biggest radius there, so labels clear it. */
  const outerR = (g: Gear) => Math.max(g.pitchR, ...gears.filter((o) => o.cx === g.cx && o.cy === g.cy).map((o) => o.pitchR))

  return (
    <>
      {/* The machine sits over the drawing; the board underneath still takes the pen. */}
      <svg className="pointer-events-none absolute inset-0 size-full" aria-label="Gear train" role="img">
        {drawOrder.map((i) => {
          const g = gears[i]
          const colour = g === driver ? DRIVER : g.depth < 0 ? LOOSE : DRIVEN
          const angle = ((g.phase + g.ratio * turned) * 180) / Math.PI
          const isPulley = pulley(i)
          const shaft = joinedBy(i, 'shaft')
          const r = g.pitchR
          return (
            <g
              key={g.id}
              className="pointer-events-auto cursor-pointer"
              onClick={() => setDriverId(g.id)}
              aria-label={`${isPulley ? 'Pulley' : 'Gear'} ${g.name}. Tap to make it the driver.`}
            >
              <g transform={`translate(${g.cx.toFixed(1)} ${g.cy.toFixed(1)}) rotate(${angle.toFixed(2)})`}>
                {isPulley ? (
                  <>
                    <circle r={r} fill="#262626" stroke={colour} strokeWidth={2.5} />
                    <circle r={r - 5} fill={colour} fillOpacity={0.12} stroke={colour} strokeOpacity={0.5} />
                  </>
                ) : (
                  <>
                    <path d={shapes.get(g.id)} fill="#262626" stroke={colour} strokeWidth={2.5} strokeLinejoin="round" />
                    <path d={shapes.get(g.id)} fill={colour} fillOpacity={0.14} />
                    <circle r={r} fill="none" stroke={colour} strokeOpacity={0.3} strokeDasharray="4 6" />
                  </>
                )}
                {/* Spokes and a hub, so every turn is easy to see. */}
                {[0, 120, 240].map((a) => (
                  <line
                    key={a}
                    x1={0}
                    y1={0}
                    x2={r - (isPulley ? 9 : m * 1.6)}
                    y2={0}
                    transform={`rotate(${a})`}
                    stroke={colour}
                    strokeWidth={a ? 1.5 : 3}
                    strokeOpacity={a ? 0.5 : 1}
                    strokeLinecap="round"
                  />
                ))}
                <circle r={Math.max(6, Math.min(r * 0.3, outerR(g) * 0.14))} fill="#262626" stroke={colour} strokeWidth={2.5} />
                {shaft ? <rect x={-3.5} y={-3.5} width={7} height={7} fill={colour} /> : null}
              </g>
              <GearLabel g={g} train={train} speed={speed} colour={colour} pulley={isPulley} outer={outerR(g)} />
            </g>
          )
        })}

        {links.map((l) => {
          if (l.kind !== 'belt' && l.kind !== 'crossed' && l.kind !== 'chain') return null
          const p = gears[l.a]
          const q = gears[l.b]
          const s = beltShape({ cx: p.cx, cy: p.cy, r: p.pitchR }, { cx: q.cx, cy: q.cy, r: q.pitchR }, l.kind === 'crossed')
          // The belt moves at the rim speed of the wheels it wraps.
          const travelled = turned * p.ratio * p.pitchR * s.sense
          const key = p.id < q.id ? `${p.id}-${q.id}` : `${q.id}-${p.id}`
          return (
            <g
              key={key}
              className="pointer-events-auto cursor-pointer"
              onClick={() => setKinds((k) => ({ ...k, [key]: NEXT_KIND[l.kind] }))}
              aria-label={`${KIND_NAME[l.kind]} from ${p.name} to ${q.name}. Tap to change it.`}
            >
              <path d={s.d} fill="none" stroke="transparent" strokeWidth={18} />
              {l.kind === 'chain' ? (
                <>
                  <path d={s.d} fill="none" stroke="#9ca3af" strokeWidth={7} strokeDasharray="8 4" strokeDashoffset={-(travelled % 12)} />
                  <path d={s.d} fill="none" stroke="#1f2937" strokeWidth={2.5} strokeDasharray="2 10" strokeDashoffset={-((travelled + 3) % 12)} />
                </>
              ) : (
                <>
                  <path d={s.d} fill="none" stroke="#78716c" strokeWidth={6} strokeLinejoin="round" />
                  <path d={s.d} fill="none" stroke="#e7e5e4" strokeWidth={2} strokeDasharray="4 22" strokeDashoffset={-(travelled % 26)} />
                </>
              )}
            </g>
          )
        })}
      </svg>

      {/* Controls */}
      <div className="absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 flex-wrap items-center gap-3 rounded-lg border border-white/15 bg-[#2e2e2e]/95 p-2 pl-3 shadow-2xl">
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          disabled={!canRun}
          className="flex h-10 items-center gap-2 rounded-md bg-[#facc15] px-4 text-sm font-bold text-[#1a1a1a] hover:bg-[#fde047] disabled:opacity-40"
        >
          {running && canRun ? <Pause className="size-4" /> : <Play className="size-4" />}
          {running && canRun ? 'Pause' : 'Run'}
        </button>
        <label className="flex items-center gap-2 text-sm text-white/80">
          <span className="whitespace-nowrap">
            Driver {driver?.name ?? ''}: <b className="tabular-nums text-white">{speed} rpm</b>
          </span>
          <input
            type="range"
            min={5}
            max={60}
            step={5}
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            className="w-32 accent-[#facc15]"
            aria-label="Driver speed in turns per minute"
          />
        </label>
        <span className="hidden text-xs text-white/50 md:inline">
          Tap a wheel to make it the driver{belts.length ? ' · tap a belt to change it' : ''}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Back to drawing"
          title="Back to drawing"
          className="grid size-9 place-items-center rounded-md text-white/60 hover:bg-white/10 hover:text-white"
        >
          <X className="size-4.5" />
        </button>
      </div>

      <Working train={train} speed={speed} pulley={pulley} />
    </>
  )
}

function GearLabel({ g, train, speed, colour, pulley, outer }: { g: Gear; train: Train; speed: number; colour: string; pulley: boolean; outer: number }) {
  // The smaller of two gears on a shaft is labelled above, clear of its partner.
  const above = outer > g.pitchR
  const y = above ? g.cy - outer - train.m - 44 : g.cy + outer + train.m + 22
  return (
    <>
      <text x={g.cx} y={y} textAnchor="middle" fontSize={15} fontWeight={700} fill={colour} className="select-none">
        {g.name} · {pulley ? `pulley Ø ${g.N}` : `${g.N} teeth`}
        {g === train.gears[train.driver] ? ' · driver' : ''}
      </text>
      <text x={g.cx} y={y + 20} textAnchor="middle" fontSize={14} fill="#e5e7eb" className="select-none">
        {g.depth < 0 ? 'not joined to the others' : train.jam ? 'locked' : `${rpm(speed * g.ratio)} rpm ${turnMark(g.ratio)}`}
      </text>
    </>
  )
}

/** The speed working, one join at a time, as a teacher would write it. */
function Working({ train, speed, pulley }: { train: Train; speed: number; pulley: (i: number) => boolean }) {
  const { gears, driver: d, jam, order, links } = train
  const D = gears[d]
  if (!D) return null
  const loose = gears.filter((g) => g.depth < 0)
  const n = (g: Gear) => rpm(speed * g.ratio)
  // An idler: meshes in and meshes out, on its own shaft, changing only the direction.
  const idlers = gears.filter(
    (g, i) => g.via === 'mesh' && gears.some((c) => c.from === i && c.via === 'mesh') && !links.some((l) => (l.a === i || l.b === i) && l.kind !== 'mesh'),
  )
  const deepest = order.length > 2 ? gears[order.reduce((a, b) => (gears[b].depth > gears[a].depth ? b : a))] : null

  return (
    <div className="absolute right-3 top-3 z-10 max-h-[calc(100%-6rem)] w-[23rem] max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-lg border border-white/15 bg-[#2e2e2e]/95 p-3.5 text-sm text-white/85 shadow-2xl">
      <p className="font-semibold text-white">How it turns</p>
      {jam ? (
        <p className="mt-2 flex gap-2 rounded-md bg-[#7f1d1d]/50 p-2.5 text-[#fecaca]">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {jam}
        </p>
      ) : null}
      <p className="mt-2 text-white/70">
        Driver <b className="text-[#facc15]">{D.name}</b>: {pulley(d) ? `pulley Ø ${D.N}` : `${D.N} teeth`}, {speed} rpm {turnWord(1)}.
      </p>
      {order.length === 1 && gears.length > 1 ? (
        <p className="mt-2 text-white/60">
          Draw circles touching so their teeth mesh, one inside another for a shaft, or a line from one to another for a belt.
        </p>
      ) : null}
      <ul className="mt-2 space-y-2.5">
        {order.slice(1).map((i) => {
          const g = gears[i]
          const p = gears[g.from!]
          const kind = g.via!
          // Sizes by teeth for gears and chains, by diameter for belts.
          const s = kind === 'belt' || kind === 'crossed' ? 'D' : 'N'
          return (
            <li key={g.id} className="rounded-md bg-black/25 p-2.5">
              {kind === 'shaft' ? (
                <p className="font-mono text-[0.8125rem] text-white">
                  <span className="text-[#7dd3fc]">
                    n<sub>{g.name}</sub> = n<sub>{p.name}</sub>
                  </span>{' '}
                  = {n(g)} rpm {turnMark(g.ratio)}
                </p>
              ) : (
                <>
                  <p className="font-mono text-[0.8125rem] text-[#7dd3fc]">
                    n<sub>{g.name}</sub> = n<sub>{p.name}</sub> × {s}
                    <sub>{p.name}</sub> ÷ {s}
                    <sub>{g.name}</sub>
                  </p>
                  <p className="font-mono text-[0.8125rem] text-white">
                    = {n(p)} × {p.N} ÷ {g.N} = {n(g)} rpm {turnMark(g.ratio)}
                  </p>
                </>
              )}
              <p className="mt-1 text-xs text-white/60">
                {kind === 'shaft'
                  ? `On the same shaft as ${p.name}, so it turns with it: same speed, same way.`
                  : kind === 'mesh'
                    ? `Meshes with ${p.name}, so it turns the other way.`
                    : kind === 'crossed'
                      ? `A crossed belt joins it to ${p.name}, so it turns the other way.`
                      : kind === 'chain'
                        ? `A chain joins it to ${p.name} (like a bicycle), so it turns the same way.`
                        : `A belt joins it to ${p.name}, so it turns the same way.`}{' '}
                {kind === 'shaft'
                  ? ''
                  : g.N > p.N
                    ? `Bigger than ${p.name}, so slower.`
                    : g.N < p.N
                      ? `Smaller than ${p.name}, so faster.`
                      : `Same size as ${p.name}, so the same speed.`}
              </p>
            </li>
          )
        })}
      </ul>
      {deepest && !jam ? <Overall train={train} last={deepest} speed={speed} /> : null}
      {idlers.length ? (
        <p className="mt-2 text-xs text-white/60">
          {idlers.map((g) => g.name).join(' and ')} {idlers.length > 1 ? 'are idlers: they change' : 'is an idler: it changes'} the direction, not the speed ratio.
        </p>
      ) : null}
      {loose.length ? (
        <p className="mt-2 text-xs text-white/50">
          {loose.map((g) => g.name).join(', ')} {loose.length > 1 ? "aren't" : "isn't"} joined to the others, so {loose.length > 1 ? 'they stay' : 'it stays'} still.
        </p>
      ) : null}
    </div>
  )
}

/** Driver to the far end in one go: the steps multiply. */
function Overall({ train, last, speed }: { train: Train; last: Gear; speed: number }) {
  const { gears } = train
  const D = gears[train.driver]
  const steps = pathTo(train, gears.indexOf(last))
    .slice(1)
    .map((i) => gears[i])
    .filter((g) => g.via !== 'shaft')
  const ratio = Math.abs(last.ratio)
  return (
    <div className="mt-3 rounded-md border border-white/10 p-2.5">
      <p className="text-xs font-semibold uppercase tracking-wide text-white/45">
        From {D.name} to {last.name}
      </p>
      <p className="mt-1 font-mono text-[0.8125rem] text-white">
        {steps.map((g) => `${gears[g.from!].N}/${g.N}`).join(' × ')} = {rpm(ratio)}
      </p>
      <p className="mt-1 text-xs text-white/60">
        {last.name} turns {rpm(ratio)} times for each turn of {D.name}: {speed} × {rpm(ratio)} = {rpm(speed * ratio)} rpm, {turnWord(last.ratio)}.
        {ratio < 1 ? ` Velocity ratio ${D.name} : ${last.name} = ${rpm(1 / ratio)} : 1, so ${last.name} turns slower but with more force.` : ''}
      </p>
    </div>
  )
}
