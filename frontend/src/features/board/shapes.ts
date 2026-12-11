// Turns a rough sketch on the board into a clean shape: a line, circle,
// ellipse, triangle, square, rectangle or other polygon. Anything that isn't
// clearly a shape (handwriting, arrows, scribbles) is left as drawn.

export interface Pt {
  x: number
  y: number
}

export type Shape =
  | { kind: 'line'; a: Pt; b: Pt; name: string }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number; name: string }
  | { kind: 'polygon'; points: Pt[]; name: string }

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

function pathLength(pts: Pt[]) {
  let n = 0
  for (let i = 1; i < pts.length; i++) n += dist(pts[i - 1], pts[i])
  return n
}

function bounds(pts: Pt[]) {
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const maxX = Math.max(...xs)
  const maxY = Math.max(...ys)
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY }
}

/** Distance from p to the segment a–b. */
function toSegment(p: Pt, a: Pt, b: Pt) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy })
}

/** Ramer–Douglas–Peucker: keeps the points that matter for the outline. */
function simplify(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts
  let worst = 0
  let at = 0
  for (let i = 1; i < pts.length - 1; i++) {
    const d = toSegment(pts[i], pts[0], pts[pts.length - 1])
    if (d > worst) {
      worst = d
      at = i
    }
  }
  if (worst <= eps) return [pts[0], pts[pts.length - 1]]
  return [...simplify(pts.slice(0, at + 1), eps).slice(0, -1), ...simplify(pts.slice(at), eps)]
}

/** Corners of a closed outline: drops points where the line barely turns. */
function corners(outline: Pt[], minTurnDeg: number, minGap: number): Pt[] {
  let pts = outline
  for (let pass = 0; pass < 4; pass++) {
    const kept: Pt[] = []
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[(i - 1 + pts.length) % pts.length]
      const cur = pts[i]
      const next = pts[(i + 1) % pts.length]
      const a1 = Math.atan2(cur.y - prev.y, cur.x - prev.x)
      const a2 = Math.atan2(next.y - cur.y, next.x - cur.x)
      let turn = Math.abs(a2 - a1) * (180 / Math.PI)
      if (turn > 180) turn = 360 - turn
      if (turn >= minTurnDeg) kept.push(cur)
    }
    // Merge corners that sit almost on top of each other.
    const merged: Pt[] = []
    for (const p of kept) {
      const last = merged[merged.length - 1]
      if (last && dist(last, p) < minGap) {
        merged[merged.length - 1] = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 }
      } else merged.push(p)
    }
    if (merged.length > 2 && dist(merged[0], merged[merged.length - 1]) < minGap) merged.pop()
    if (merged.length === pts.length) return merged
    pts = merged
  }
  return pts
}

function angleAt(prev: Pt, cur: Pt, next: Pt) {
  const a = Math.atan2(prev.y - cur.y, prev.x - cur.x)
  const b = Math.atan2(next.y - cur.y, next.x - cur.x)
  let d = Math.abs(a - b) * (180 / Math.PI)
  if (d > 180) d = 360 - d
  return d
}

const POLYGON_NAMES: Record<number, string> = { 5: 'Pentagon', 6: 'Hexagon' }

/** Average distance from the stroke to the polygon's edges. */
function polygonError(stroke: Pt[], poly: Pt[]) {
  let total = 0
  for (const p of stroke) {
    let best = Infinity
    for (let i = 0; i < poly.length; i++) best = Math.min(best, toSegment(p, poly[i], poly[(i + 1) % poly.length]))
    total += best
  }
  return total / stroke.length
}

/** Average distance from the stroke to an ellipse filling the bounding box. */
function ellipseError(stroke: Pt[], cx: number, cy: number, rx: number, ry: number) {
  let total = 0
  for (const p of stroke) {
    const dx = p.x - cx
    const dy = p.y - cy
    const d = Math.hypot(dx, dy)
    if (!d) continue
    const c = dx / d
    const s = dy / d
    const re = 1 / Math.sqrt((c / (rx || 1)) ** 2 + (s / (ry || 1)) ** 2)
    total += Math.abs(d - re)
  }
  return total / stroke.length
}

/**
 * The furthest any drawn point is from that ellipse. A dome or a D shape is
 * roundish on average, but its square corners stick out a long way.
 */
function ellipseWorst(stroke: Pt[], cx: number, cy: number, rx: number, ry: number) {
  let worst = 0
  for (const p of stroke) {
    const dx = p.x - cx
    const dy = p.y - cy
    const d = Math.hypot(dx, dy)
    if (!d) continue
    const re = 1 / Math.sqrt((dx / d / (rx || 1)) ** 2 + (dy / d / (ry || 1)) ** 2)
    worst = Math.max(worst, Math.abs(d - re))
  }
  return worst
}

/** The furthest any drawn point is from the polygon's edges. */
function worstMiss(stroke: Pt[], poly: Pt[]) {
  let worst = 0
  for (const p of stroke) {
    let best = Infinity
    for (let i = 0; i < poly.length; i++) best = Math.min(best, toSegment(p, poly[i], poly[(i + 1) % poly.length]))
    worst = Math.max(worst, best)
  }
  return worst
}

export function recognize(stroke: Pt[]): Shape | null {
  const shape = recognizeAny(stroke)
  // A polygon that leaves part of the drawing well outside it (a step, a
  // notch) would throw a real feature away: keep the drawing as it is.
  if (shape?.kind === 'polygon') {
    const box = bounds(stroke)
    if (worstMiss(stroke, shape.points) > Math.hypot(box.w, box.h) * 0.08) return null
  }
  return shape
}

function recognizeAny(stroke: Pt[]): Shape | null {
  if (stroke.length < 6) return null
  const box = bounds(stroke)
  const size = Math.hypot(box.w, box.h)
  if (size < 30) return null
  const length = pathLength(stroke)
  const first = stroke[0]
  const last = stroke[stroke.length - 1]
  const gap = dist(first, last)

  // ---- Open strokes: a straight line, or nothing.
  if (gap > size * 0.28) {
    if (gap / length < 0.9) return null
    let b = last
    const deg = (Math.atan2(last.y - first.y, last.x - first.x) * 180) / Math.PI
    // Nearly level or upright: make it exactly so.
    if (Math.abs(deg) < 7 || Math.abs(Math.abs(deg) - 180) < 7) b = { x: last.x, y: first.y }
    else if (Math.abs(Math.abs(deg) - 90) < 7) b = { x: first.x, y: last.y }
    return { kind: 'line', a: first, b, name: 'Line' }
  }

  // ---- Closed strokes.
  const loop = [...stroke, first]
  const outline = simplify(loop, size * 0.045).slice(0, -1)
  const found = corners(outline, 32, size * 0.12)

  // How round is it? Spread of distances from the centre.
  const cx = box.minX + box.w / 2
  const cy = box.minY + box.h / 2
  const radii = stroke.map((p) => Math.hypot((p.x - cx) / (box.w || 1), (p.y - cy) / (box.h || 1)))
  const mean = radii.reduce((s, r) => s + r, 0) / radii.length
  const spread = Math.sqrt(radii.reduce((s, r) => s + (r - mean) ** 2, 0) / radii.length) / mean

  // Only an outline that stays close to an ellipse all the way round can
  // become one: otherwise a dome, arch or D shape loses its corners.
  const ovalAllRound = ellipseWorst(stroke, cx, cy, box.w / 2, box.h / 2) < size * 0.06

  // A rounded outline whose curve fits better than any corners: an ellipse.
  const roundFit =
    spread < 0.16 && ovalAllRound && ellipseError(stroke, cx, cy, box.w / 2, box.h / 2) < polygonError(stroke, found) * 1.2
  if (roundFit) {
    const round = Math.abs(box.w - box.h) / Math.max(box.w, box.h) < 0.18
    const r = (box.w + box.h) / 4
    return round
      ? { kind: 'ellipse', cx, cy, rx: r, ry: r, name: 'Circle' }
      : { kind: 'ellipse', cx, cy, rx: box.w / 2, ry: box.h / 2, name: 'Ellipse' }
  }

  if (found.length === 3) return { kind: 'polygon', points: found, name: 'Triangle' }

  if (found.length === 4) {
    const angles = found.map((p, i) => angleAt(found[(i + 3) % 4], p, found[(i + 1) % 4]))
    const square = angles.every((a) => Math.abs(a - 90) < 20)
    if (square) {
      // A rectangle drawn roughly level becomes a neat, level one.
      const tilt = (Math.atan2(found[1].y - found[0].y, found[1].x - found[0].x) * 180) / Math.PI
      const level = [0, 90, 180, -90, -180].some((a) => Math.abs(tilt - a) < 12)
      const b = bounds(found)
      const isSquare = Math.abs(b.w - b.h) / Math.max(b.w, b.h) < 0.15
      if (level) {
        const w = isSquare ? (b.w + b.h) / 2 : b.w
        const h = isSquare ? w : b.h
        const x = b.minX + (b.w - w) / 2
        const y = b.minY + (b.h - h) / 2
        return {
          kind: 'polygon',
          points: [
            { x, y },
            { x: x + w, y },
            { x: x + w, y: y + h },
            { x, y: y + h },
          ],
          name: isSquare ? 'Square' : 'Rectangle',
        }
      }
      return { kind: 'polygon', points: found, name: isSquare ? 'Square' : 'Rectangle' }
    }
    return { kind: 'polygon', points: found, name: 'Quadrilateral' }
  }

  // Pentagons and hexagons are nearly round too: keep the corners when the
  // straight edges fit the drawing clearly better than a curve does.
  const named = POLYGON_NAMES[found.length]
  // A pentagon or hexagon has sides of about the same length; a dome traced
  // by six straight pieces (one long flat bottom, short ones round the top)
  // is not one.
  const sides = found.map((p, i) => dist(p, found[(i + 1) % found.length]))
  const even = sides.length > 0 && Math.min(...sides) / Math.max(...sides) > 0.45
  if (named && even && polygonError(stroke, found) < ellipseError(stroke, cx, cy, box.w / 2, box.h / 2) * 0.6) {
    return { kind: 'polygon', points: found, name: named }
  }

  if (spread < 0.16 && ovalAllRound) {
    const round = Math.abs(box.w - box.h) / Math.max(box.w, box.h) < 0.18
    const r = (box.w + box.h) / 4
    return round
      ? { kind: 'ellipse', cx, cy, rx: r, ry: r, name: 'Circle' }
      : { kind: 'ellipse', cx, cy, rx: box.w / 2, ry: box.h / 2, name: 'Ellipse' }
  }

  return null
}
