// Reads a rough sketch of a mechanical part from the board, the way a CAD
// program cleans up a sketch before extruding or revolving it: strokes are
// joined into closed outlines, wobbly lines straightened, nearly-square
// edges made square, matching steps lined up, round loops turned into true
// circles (holes), and a long straight line through the part taken as the
// centre line to spin round. Pure geometry, in board pixels (y down).
//
// The CAD tidy-up only suits straight-edged parts. When it would bend a
// freehand outline out of shape (a car, a leaf), the outline keeps the
// teacher's drawing with just the wobble taken out.
import type { Pt, Shape } from './shapes'
import type { V2 } from './solids'

export interface SketchRead {
  /** The part's outline, neatened. */
  outer: V2[]
  /** Holes through it, neatened. */
  holes: V2[][]
  /** Which holes are circles (true round holes). */
  holeRound: boolean[]
  /**
   * Other closed outlines drawn outside the main one, such as a car's
   * wheels: each is extruded alongside it as a separate piece.
   */
  parts: V2[][]
  /** A centre line drawn through the part, to spin round. */
  axis: { dir: 'h' | 'v'; at: number } | null
  /** The strokes as drawn, to show beside the neat version. */
  raw: V2[][]
}

const d2 = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1])

function lengthOf(p: V2[]) {
  let n = 0
  for (let i = 1; i < p.length; i++) n += d2(p[i - 1], p[i])
  return n
}

function area(p: V2[]) {
  let s = 0
  for (let i = 0; i < p.length; i++) {
    const a = p[i]
    const b = p[(i + 1) % p.length]
    s += a[0] * b[1] - b[0] * a[1]
  }
  return s / 2
}

function boxOf(p: V2[]) {
  const xs = p.map((q) => q[0])
  const ys = p.map((q) => q[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
}

function inside(p: V2, poly: V2[]) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}

/** Distance from p to the line through a and b. */
function offLine(p: V2, a: V2, b: V2) {
  const l = d2(a, b)
  if (!l) return d2(p, a)
  return Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / l
}

/** Ramer–Douglas–Peucker: indices of the corners of an open path. */
function rdp(p: V2[], eps: number, from = 0, to = p.length - 1): number[] {
  if (to - from < 2) return [from, to]
  let worst = 0
  let at = from
  for (let i = from + 1; i < to; i++) {
    const d = offLine(p[i], p[from], p[to])
    if (d > worst) {
      worst = d
      at = i
    }
  }
  if (worst <= eps) return [from, to]
  return [...rdp(p, eps, from, at).slice(0, -1), ...rdp(p, eps, at, to)]
}

/** Indices of the corners of a closed loop. */
function cornerIndices(loop: V2[], eps: number): number[] {
  // Split at the point furthest from the start, so both halves are open paths.
  let far = 0
  for (let i = 1; i < loop.length; i++) if (d2(loop[i], loop[0]) > d2(loop[far], loop[0])) far = i
  const ring = [...loop, loop[0]]
  const a = rdp(ring, eps, 0, far)
  const b = rdp(ring, eps, far, loop.length)
  return [...a.slice(0, -1), ...b.slice(0, -1)]
}

/** A straight line fitted through points (centre and direction), snapped level or upright when close. */
function fitLine(pts: V2[]): { c: V2; d: V2 } {
  const c: V2 = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length]
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (const [x, y] of pts) {
    sxx += (x - c[0]) ** 2
    sxy += (x - c[0]) * (y - c[1])
    syy += (y - c[1]) ** 2
  }
  const t = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  const deg = Math.abs((t * 180) / Math.PI) % 180
  if (deg < 12 || deg > 168) return { c, d: [1, 0] }
  if (Math.abs(deg - 90) < 12) return { c, d: [0, 1] }
  return { c, d: [Math.cos(t), Math.sin(t)] }
}

/** Where two lines cross, or null if they are (nearly) parallel. */
function meet(l1: { c: V2; d: V2 }, l2: { c: V2; d: V2 }): V2 | null {
  const den = l1.d[0] * l2.d[1] - l1.d[1] * l2.d[0]
  if (Math.abs(den) < 0.08) return null
  const t = ((l2.c[0] - l1.c[0]) * l2.d[1] - (l2.c[1] - l1.c[1]) * l2.d[0]) / den
  return [l1.c[0] + l1.d[0] * t, l1.c[1] + l1.d[1] * t]
}

/** Drop repeated points and corners that don't turn. */
function tidy(p: V2[], size: number): V2[] {
  let pts = p.filter((q, i) => d2(q, p[(i + 1) % p.length]) > size * 0.004)
  for (let pass = 0; pass < 3 && pts.length > 3; pass++) {
    pts = pts.filter((q, i) => {
      const a = pts[(i - 1 + pts.length) % pts.length]
      const c = pts[(i + 1) % pts.length]
      return offLine(q, a, c) > size * 0.006
    })
  }
  return pts
}

/** Values within tol of each other become the same value: steps line up. */
function cluster(values: number[], tol: number): (v: number) => number {
  const sorted = [...values].sort((a, b) => a - b)
  const groups: number[][] = []
  for (const v of sorted) {
    const g = groups[groups.length - 1]
    if (g && v - g[g.length - 1] <= tol) g.push(v)
    else groups.push([v])
  }
  const means = groups.map((g) => ({ lo: g[0], hi: g[g.length - 1], m: g.reduce((s, x) => s + x, 0) / g.length }))
  return (v) => means.find((g) => v >= g.lo - 1e-9 && v <= g.hi + 1e-9)?.m ?? v
}

/** Is this loop a circle? Then return it as one. */
function asCircle(loop: V2[]): { c: V2; r: number } | null {
  if (loop.length < 12) return null
  const c: V2 = [loop.reduce((s, p) => s + p[0], 0) / loop.length, loop.reduce((s, p) => s + p[1], 0) / loop.length]
  const rs = loop.map((p) => d2(p, c))
  const mean = rs.reduce((s, r) => s + r, 0) / rs.length
  const sd = Math.sqrt(rs.reduce((s, r) => s + (r - mean) ** 2, 0) / rs.length)
  return sd / mean < 0.11 ? { c, r: mean } : null
}

const circlePts = (c: V2, r: number, n = 48): V2[] =>
  Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos((i / n) * Math.PI * 2), c[1] + r * Math.sin((i / n) * Math.PI * 2)] as V2)

/** Is this loop an oval (a wheel drawn a bit squashed)? Then return it as a true ellipse. */
function asEllipse(loop: V2[]): V2[] | null {
  if (loop.length < 12) return null
  const b = boxOf(loop)
  const rx = (b.x1 - b.x0) / 2
  const ry = (b.y1 - b.y0) / 2
  if (rx < 4 || ry < 4) return null
  const cx = (b.x0 + b.x1) / 2
  const cy = (b.y0 + b.y1) / 2
  // How far each point is from the ellipse: 0 on it.
  const err = loop.reduce((t, [x, y]) => t + Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1), 0) / loop.length
  if (err > 0.09) return null
  return Array.from({ length: 48 }, (_, i) => {
    const t = (i / 48) * Math.PI * 2
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as V2
  })
}

/** Distance from p to the segment a–b. */
function toSegment(p: V2, a: V2, b: V2) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l2 = dx * dx + dy * dy
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t)
}

/** The furthest any drawn point lies from the outline. */
function furthestFrom(loop: V2[], poly: V2[]) {
  let worst = 0
  for (const p of loop) {
    let best = Infinity
    for (let i = 0; i < poly.length; i++) best = Math.min(best, toSegment(p, poly[i], poly[(i + 1) % poly.length]))
    worst = Math.max(worst, best)
  }
  return worst
}

/** Does the outline cross itself anywhere? */
function crossesItself(poly: V2[]) {
  const n = poly.length
  const hit = (a: V2, b: V2, c: V2, d: V2) => {
    const o = (p: V2, q: V2, r: V2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (hit(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return true
    }
  }
  return false
}

/** The outline as drawn, with only the wobble taken out: true to freehand shapes. */
function faithful(loop: V2[], size: number): V2[] {
  const idx = cornerIndices(loop, Math.max(1.5, size * 0.008))
  return tidy(idx.map((i) => loop[i]), size)
}

/** Neaten one closed loop: corners, square edges, lined-up steps. */
function neaten(loop: V2[]): { pts: V2[]; round: boolean } {
  const round = asCircle(loop)
  if (round) return { pts: circlePts(round.c, round.r), round: true }
  const oval = asEllipse(loop)
  if (oval) return { pts: oval, round: false }
  const b = boxOf(loop)
  const size = Math.max(b.x1 - b.x0, b.y1 - b.y0) || 1
  const idx = cornerIndices(loop, Math.max(4, size * 0.035))
  if (idx.length < 3) return { pts: [], round: false }
  // Fit a line through the ink between each pair of corners (leaving out the
  // rounded bits near the corners), then put each corner where lines meet.
  const n = loop.length
  const lines = idx.map((from, k) => {
    const to = idx[(k + 1) % idx.length]
    const span = (to - from + n) % n || n
    const trim = Math.floor(span * 0.15)
    const run: V2[] = []
    for (let i = trim; i <= span - trim; i++) run.push(loop[(from + i) % n])
    return fitLine(run.length >= 2 ? run : [loop[from], loop[to % n]])
  })
  let pts = idx.map((at, k) => meet(lines[(k - 1 + lines.length) % lines.length], lines[k]) ?? loop[at])
  // A corner that lands far from the ink (two lines nearly in line) stays where it was drawn.
  pts = pts.map((p, k) => (d2(p, loop[idx[k]]) > size * 0.15 ? loop[idx[k]] : p))
  // Steps at nearly the same height (or position) line up exactly.
  const fx = cluster(pts.map((p) => p[0]), size * 0.035)
  const fy = cluster(pts.map((p) => p[1]), size * 0.035)
  pts = pts.map(([x, y]) => [fx(x), fy(y)] as V2)
  const neat = tidy(pts, size)
  // Keep the CAD tidy-up only if it still looks like what was drawn: no
  // folds, no corner pulled away from the ink, about the same area.
  const drawnArea = Math.abs(area(loop)) || 1
  const fits =
    neat.length >= 3 &&
    !crossesItself(neat) &&
    furthestFrom(loop, neat) < size * 0.03 &&
    Math.abs(Math.abs(area(neat)) - drawnArea) / drawnArea < 0.08
  return { pts: fits ? neat : faithful(loop, size), round: false }
}

/** A shape that Shape magic already neatened, as points again. */
export function shapePoints(s: Shape): Pt[] {
  if (s.kind === 'line') return [s.a, s.b]
  if (s.kind === 'ellipse') {
    return Array.from({ length: 49 }, (_, i) => {
      const t = (i / 48) * Math.PI * 2
      return { x: s.cx + s.rx * Math.cos(t), y: s.cy + s.ry * Math.sin(t) }
    })
  }
  return [...s.points, s.points[0]]
}

export function readSketch(strokes: Pt[][]): SketchRead | { error: string } {
  const all = strokes.map((s) => s.map((p) => [p.x, p.y] as V2)).filter((s) => s.length >= 2 && lengthOf(s) > 12)
  if (!all.length) return { error: 'Draw the outline of a part first.' }
  const box = boxOf(all.flat())
  const diag = Math.hypot(box.x1 - box.x0, box.y1 - box.y0) || 1
  const tol = Math.max(18, diag * 0.06)

  const loops: V2[][] = []
  const open: V2[][] = []
  for (const s of all) {
    if (d2(s[0], s[s.length - 1]) < tol && lengthOf(s) > tol * 3) loops.push(s)
    else open.push(s)
  }

  // Join open strokes end to end, as a teacher draws an outline line by line.
  const used = open.map(() => false)
  const chains: V2[][] = []
  for (;;) {
    let start = -1
    open.forEach((s, i) => {
      if (!used[i] && (start < 0 || lengthOf(s) > lengthOf(open[start]))) start = i
    })
    if (start < 0) break
    used[start] = true
    let chain = [...open[start]]
    for (;;) {
      let best: { j: number; d: number; how: 'tail-start' | 'tail-end' | 'head-end' | 'head-start' } | null = null
      open.forEach((s, j) => {
        if (used[j]) return
        const head = chain[0]
        const tail = chain[chain.length - 1]
        const options = [
          { d: d2(tail, s[0]), how: 'tail-start' as const },
          { d: d2(tail, s[s.length - 1]), how: 'tail-end' as const },
          { d: d2(head, s[s.length - 1]), how: 'head-end' as const },
          { d: d2(head, s[0]), how: 'head-start' as const },
        ]
        for (const o of options) if (o.d < tol && (!best || o.d < best.d)) best = { j, ...o }
      })
      if (!best) break
      const { j, how } = best as { j: number; how: string }
      used[j] = true
      const s = open[j]
      if (how === 'tail-start') chain = [...chain, ...s]
      else if (how === 'tail-end') chain = [...chain, ...[...s].reverse()]
      else if (how === 'head-end') chain = [...s, ...chain]
      else chain = [...[...s].reverse(), ...chain]
    }
    if (d2(chain[0], chain[chain.length - 1]) < tol && lengthOf(chain) > tol * 3) loops.push(chain)
    else chains.push(chain)
  }

  // A long straight line, nearly level or upright, is the centre line.
  let axis: SketchRead['axis'] = null
  let axisChain = -1
  chains.forEach((c, i) => {
    const a = c[0]
    const b = c[c.length - 1]
    const len = d2(a, b)
    if (len < diag * 0.3 || c.some((p) => offLine(p, a, b) > Math.max(6, len * 0.04))) return
    const deg = Math.abs((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI) % 180
    const dir = deg < 10 || deg > 170 ? 'h' : Math.abs(deg - 90) < 10 ? 'v' : null
    if (!dir) return
    if (axisChain < 0 || len > d2(chains[axisChain][0], chains[axisChain][chains[axisChain].length - 1])) {
      axisChain = i
      axis = { dir, at: dir === 'h' ? (a[1] + b[1]) / 2 : (a[0] + b[0]) / 2 }
    }
  })

  // Half a turned part drawn down to the centre line: close it along the line.
  if (!loops.length && axis) {
    const ax = axis as NonNullable<SketchRead['axis']>
    const near = (p: V2) => Math.abs((ax.dir === 'h' ? p[1] : p[0]) - ax.at) < tol
    const half = chains.find((c, i) => i !== axisChain && near(c[0]) && near(c[c.length - 1]) && lengthOf(c) > diag * 0.3)
    if (half) loops.push(half)
  }
  // A nearly closed outline: close it.
  if (!loops.length) {
    const nearly = chains
      .filter((c, i) => i !== axisChain && d2(c[0], c[c.length - 1]) < diag * 0.25 && lengthOf(c) > diag)
      .sort((a, b) => lengthOf(b) - lengthOf(a))[0]
    if (nearly) loops.push(nearly)
  }
  if (!loops.length) return { error: 'Join the outline up into a closed shape, then try again.' }

  loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))
  const outerRaw = loops[0]
  const outer = neaten(outerRaw)
  if (outer.pts.length < 3) return { error: 'The outline is too small to read. Draw it bigger.' }

  const holes: V2[][] = []
  const holeRound: boolean[] = []
  const parts: V2[][] = []
  const outerArea = Math.abs(area(outer.pts))
  for (const l of loops.slice(1)) {
    const c: V2 = [l.reduce((s, p) => s + p[0], 0) / l.length, l.reduce((s, p) => s + p[1], 0) / l.length]
    const n = neaten(l)
    if (n.pts.length < 3) continue
    if (inside(c, outer.pts)) {
      holes.push(n.pts)
      holeRound.push(n.round)
    } else if (Math.abs(area(n.pts)) > outerArea * 0.01) {
      // Outside the main outline (a wheel): a piece of its own.
      parts.push(n.pts)
    }
  }

  // An axis only counts if it runs through or along the part.
  if (axis) {
    const ob = boxOf(outer.pts)
    const ax = axis as NonNullable<SketchRead['axis']>
    const [lo, hi] = ax.dir === 'h' ? [ob.y0, ob.y1] : [ob.x0, ob.x1]
    const span = hi - lo
    if (ax.at < lo - span * 0.15 || ax.at > hi + span * 0.15) axis = null
  }

  const raw = all.map((s) => {
    const step = Math.max(1, Math.floor(s.length / 60))
    return s.filter((_, i) => i % step === 0 || i === s.length - 1)
  })
  return { outer: outer.pts, holes, holeRound, parts, axis, raw }
}
