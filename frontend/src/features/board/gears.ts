// Gear trains drawn on the board. Pure maths, in board pixels (y down, so a
// positive angle turns clockwise on screen).
// - Circles drawn touching become spur gears that mesh: same tooth size
//   (module) for all, tooth count from each size, centres nudged to exactly
//   the right distance apart, teeth lined up to interlock.
// - A circle drawn inside another, on the same centre, is fixed to the same
//   shaft: a compound gear.
// - A line drawn from one circle to another is a belt (two lines that cross:
//   a crossed belt). A belt can be switched to a chain.
import { gearOutline } from './mech'

export interface DrawnCircle {
  id: number
  cx: number
  cy: number
  r: number
}

export interface DrawnLine {
  id: number
  a: { x: number; y: number }
  b: { x: number; y: number }
}

/** How two wheels are joined. */
export type LinkKind = 'mesh' | 'shaft' | 'belt' | 'crossed' | 'chain'

/** A belt drawn between two circles (by circle id). */
export interface Belt {
  a: number
  b: number
  /** Drawn as two lines that cross. */
  crossed: boolean
  /** The drawn lines it came from. */
  lines: number[]
}

export interface Gear {
  /** The board item it was drawn as. */
  id: number
  /** A, B, C… from left to right. */
  name: string
  cx: number
  cy: number
  /** Number of teeth. */
  N: number
  /** Pitch circle radius: where the teeth meet the other gear's. */
  pitchR: number
  /** Turns per turn of the driver; negative turns the other way. 0: not connected. */
  ratio: number
  /** Angle (radians) when the driver is at 0, so the teeth interlock. */
  phase: number
  /** The gear that turns this one (null for the driver or a loose gear). */
  from: number | null
  /** How it is joined to the gear that turns it. */
  via: LinkKind | null
  /** How many joins from the driver; -1 when not connected. */
  depth: number
}

/** A join between two gears, by index. */
export interface Link {
  a: number
  b: number
  kind: LinkKind
}

export interface Train {
  gears: Gear[]
  /** Module: tooth size in board pixels. */
  m: number
  links: Link[]
  driver: number
  /** Gear indices in the order the drive reaches them. */
  order: number[]
  /** Why the train can't turn, if it can't. */
  jam: string | null
}

const TAU = Math.PI * 2

/** Is this drawn ellipse round enough to be a gear? */
export const isRound = (rx: number, ry: number) => Math.abs(rx - ry) <= 0.25 * Math.max(rx, ry)

const onShaft = (a: DrawnCircle, b: DrawnCircle) => Math.hypot(b.cx - a.cx, b.cy - a.cy) < 0.35 * Math.min(a.r, b.r)

/** Lines drawn from one circle to another: belts. */
export function beltsFrom(circles: DrawnCircle[], lines: DrawnLine[]): Belt[] {
  // The circle whose rim an end is nearest, if the end is on or in one.
  const hit = (p: { x: number; y: number }) => {
    let best: { c: DrawnCircle; off: number } | null = null
    for (const c of circles) {
      const d = Math.hypot(p.x - c.cx, p.y - c.cy)
      if (d > c.r * 1.25 + 10) continue
      const off = Math.abs(d - c.r)
      if (!best || off < best.off) best = { c, off }
    }
    return best?.c ?? null
  }
  const found = new Map<string, Belt & { segs: DrawnLine[] }>()
  for (const l of lines) {
    const ca = hit(l.a)
    const cb = hit(l.b)
    if (!ca || !cb || ca === cb || onShaft(ca, cb)) continue
    const [a, b] = ca.id < cb.id ? [ca.id, cb.id] : [cb.id, ca.id]
    const key = `${a}-${b}`
    const belt = found.get(key) ?? { a, b, crossed: false, lines: [], segs: [] }
    belt.crossed ||= belt.segs.some((s) => crosses(s, l))
    belt.lines.push(l.id)
    belt.segs.push(l)
    found.set(key, belt)
  }
  return [...found.values()].map((b) => ({ a: b.a, b: b.b, crossed: b.crossed, lines: b.lines }))
}

function crosses(p: DrawnLine, q: DrawnLine) {
  const side = (a: DrawnLine['a'], b: DrawnLine['a'], c: DrawnLine['a']) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
  return side(p.a, p.b, q.a) !== side(p.a, p.b, q.b) && side(q.a, q.b, p.a) !== side(q.a, q.b, p.b)
}

/** How many times faster `g` turns than `p` (negative: the other way), joined by `kind`. */
function factor(kind: LinkKind, p: Gear, g: Gear) {
  if (kind === 'shaft') return 1
  // Same tooth size for all, so the pitch diameter goes with the teeth:
  // belts, chains and meshing gears all share N_p ÷ N_g.
  const k = p.N / g.N
  return kind === 'mesh' || kind === 'crossed' ? -k : k
}

/**
 * Gears from the circles on the board, joined by touching, by shafts and by
 * `belts` (circle ids), driven by `driverId` (or the first gear).
 */
export function buildTrain(circles: DrawnCircle[], belts: { a: number; b: number; kind: LinkKind }[], driverId: number | null): Train {
  const sorted = [...circles].sort((a, b) => a.cx - b.cx || a.cy - b.cy)
  const minD = Math.min(...sorted.map((c) => c.r * 2))
  // One tooth size for every gear, so any two can mesh. The smallest gear
  // gets about 14 teeth; teeth never get too small to see.
  const m = Math.max(5, Math.min(14, minD / 14))
  const gears: Gear[] = sorted.map((c, i) => {
    const N = Math.max(8, Math.round((c.r * 2) / m))
    return { id: c.id, name: String.fromCharCode(65 + (i % 26)), cx: c.cx, cy: c.cy, N, pitchR: (N * m) / 2, ratio: 0, phase: 0, from: null, via: null, depth: -1 }
  })
  if (!gears.length) return { gears, m, links: [], driver: 0, order: [], jam: null }

  const links: Link[] = []
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i]
      const b = sorted[j]
      if (onShaft(a, b)) {
        links.push({ a: i, b: j, kind: 'shaft' })
        continue
      }
      // Drawn touching (a little apart or overlapping is fine): they mesh.
      const d = Math.hypot(b.cx - a.cx, b.cy - a.cy)
      const tol = 0.25 * Math.min(a.r, b.r) + 8
      if (Math.abs(d - (a.r + b.r)) < tol) links.push({ a: i, b: j, kind: 'mesh' })
    }
  }
  const index = new Map(gears.map((g, i) => [g.id, i]))
  for (const b of belts) {
    const i = index.get(b.a)
    const j = index.get(b.b)
    if (i !== undefined && j !== undefined && i !== j) links.push({ a: i, b: j, kind: b.kind })
  }
  const next = gears.map((_, i) => links.flatMap((l) => (l.a === i ? [{ j: l.b, kind: l.kind }] : l.b === i ? [{ j: l.a, kind: l.kind }] : [])))

  const driver = Math.max(0, gears.findIndex((g) => g.id === driverId))
  gears[driver].ratio = 1
  gears[driver].depth = 0
  const order = [driver]
  let jam: string | null = null
  // Walk out from the driver, one join at a time.
  for (let q = 0; q < order.length; q++) {
    const i = order[q]
    const p = gears[i]
    for (const { j, kind } of next[i]) {
      const g = gears[j]
      const want = p.ratio * factor(kind, p, g)
      if (g.depth >= 0) {
        // Already turning: the two ways of turning it must agree.
        if (!jam && Math.abs(g.ratio - want) > 1e-6 * Math.max(1, Math.abs(want))) {
          jam =
            Math.sign(g.ratio) !== Math.sign(want)
              ? `${p.name} and ${g.name} are pushed to turn opposite ways at once, so the whole train locks.${kind === 'mesh' ? ' An odd number of gears meshing in a ring can never turn.' : ''}`
              : `${g.name} would have to turn at two different speeds at once, so the whole train locks.`
        }
        continue
      }
      g.ratio = want
      g.from = i
      g.via = kind
      g.depth = p.depth + 1
      if (kind === 'shaft') {
        g.cx = p.cx
        g.cy = p.cy
      } else if (kind === 'mesh') {
        // Centre exactly the right distance away, along the line it was drawn on.
        const dx = g.cx - p.cx
        const dy = g.cy - p.cy
        const len = Math.hypot(dx, dy) || 1
        const dist = p.pitchR + g.pitchR
        g.cx = p.cx + (dx / len) * dist
        g.cy = p.cy + (dy / len) * dist
        // Line the teeth up: where they touch, a tooth of one sits in a gap of
        // the other. In tooth pitches, the two positions add up to a half.
        const theta = Math.atan2(dy, dx)
        const u = ((theta - p.phase) * p.N) / TAU
        g.phase = theta + Math.PI - (TAU / g.N) * (0.5 - u)
      }
      order.push(j)
    }
  }
  return { gears, m, links, driver, order, jam }
}

/** The gear's outline as an SVG path, centred on 0, 0. */
export function gearPath(m: number, N: number): string {
  const pts = gearOutline(m, N)
  return `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`
}

export interface BeltShape {
  d: string
  /** Length of the whole loop. */
  length: number
  /** +1 when the loop runs the way the first wheel's rim moves turning clockwise, else -1. */
  sense: number
}

/**
 * A belt (or chain) looped round two wheels: straight runs on the common
 * tangents, wrapped round the far side of each wheel.
 */
export function beltShape(p: { cx: number; cy: number; r: number }, q: { cx: number; cy: number; r: number }, crossed: boolean): BeltShape {
  const d = Math.hypot(q.cx - p.cx, q.cy - p.cy) || 1
  const phi = Math.atan2(q.cy - p.cy, q.cx - p.cx)
  const beta = Math.acos(Math.max(-1, Math.min(1, (crossed ? p.r + q.r : p.r - q.r) / d)))
  const at = (c: typeof p, a: number) => [c.cx + c.r * Math.cos(a), c.cy + c.r * Math.sin(a)] as const
  const f = (n: number) => n.toFixed(1)
  const wrapP = TAU - 2 * beta
  const wrapQ = crossed ? TAU - 2 * beta : 2 * beta
  // From the first wheel to the second along one tangent, round the second,
  // back along the other tangent, round the first.
  const p1 = at(p, phi + beta)
  const q1 = at(q, crossed ? phi + beta + Math.PI : phi + beta)
  const q2 = at(q, crossed ? phi - beta + Math.PI : phi - beta)
  const p2 = at(p, phi - beta)
  const sweepQ = crossed ? 1 : 0
  const d1 = `M${f(p1[0])} ${f(p1[1])}L${f(q1[0])} ${f(q1[1])}`
  const d2 = `A${f(q.r)} ${f(q.r)} 0 ${wrapQ > Math.PI ? 1 : 0} ${sweepQ} ${f(q2[0])} ${f(q2[1])}`
  const d3 = `L${f(p2[0])} ${f(p2[1])}A${f(p.r)} ${f(p.r)} 0 ${wrapP > Math.PI ? 1 : 0} 0 ${f(p1[0])} ${f(p1[1])}Z`
  const run = Math.hypot(q1[0] - p1[0], q1[1] - p1[1])
  // The first wheel's rim at p1, turning clockwise (angle growing), moves
  // along (−sin, cos); the loop starts out along p1 → q1.
  const a = phi + beta
  const sense = Math.sign(-Math.sin(a) * (q1[0] - p1[0]) + Math.cos(a) * (q1[1] - p1[1])) || 1
  return { d: d1 + d2 + d3, length: 2 * run + wrapP * p.r + wrapQ * q.r, sense }
}

/** Turns per minute, tidy. */
export const rpm = (n: number) => {
  const r = Math.round(Math.abs(n) * 10) / 10
  return Number.isInteger(r) ? String(r) : r.toFixed(1)
}

/** The steps from the driver to this gear: [driver, …, gear]. */
export function pathTo(train: Train, i: number): number[] {
  const out: number[] = []
  let at: number | null = i
  while (at !== null && at >= 0) {
    out.unshift(at)
    at = train.gears[at].from
  }
  return out
}
