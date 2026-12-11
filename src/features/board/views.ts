// Orthographic views of a mesh, drawn the way a technical-drawing class
// draws them: outlines and sharp edges as solid lines, edges behind the part
// as dashed hidden lines, and centre lines through anything round.
import type { Mesh } from './mech'
import type { V2, V3 } from './solids'

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

export interface ViewDir {
  /** From the part towards the viewer. */
  dir: V3
  /** Right and up on the paper. */
  u: V3
  v: V3
}

export const VIEW_DIRS = {
  front: { dir: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  plan: { dir: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },
  /** Seen from the left. First angle puts it to the right of the front view. */
  left: { dir: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  /** Seen from the right. Third angle puts it to the right of the front view. */
  right: { dir: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },
  iso: { dir: unit([1, 1, 1]), u: unit([1, 0, -1]), v: unit([-1, 2, -1]) },
} satisfies Record<string, ViewDir>

export interface Edge {
  a: number
  b: number
  faces: number[]
  /** Faces meet at a real corner, not a smooth curve. */
  sharp: boolean
}

/** Every edge of the mesh once, with the faces on each side. */
export function edgesOf(mesh: Mesh): Edge[] {
  const map = new Map<string, Edge>()
  mesh.faces.forEach((f, fi) => {
    for (const loop of [f.loop, ...(f.holes ?? [])]) {
      for (let i = 0; i < loop.length; i++) {
        const a = loop[i]
        const b = loop[(i + 1) % loop.length]
        if (a === b) continue
        const key = a < b ? `${a}-${b}` : `${b}-${a}`
        const e = map.get(key)
        if (e) e.faces.push(fi)
        else map.set(key, { a, b, faces: [fi], sharp: false })
      }
    }
  })
  for (const e of map.values()) {
    const [f0, f1] = e.faces
    e.sharp = f1 === undefined || dot(mesh.faces[f0].n, mesh.faces[f1].n) < 0.94
  }
  return [...map.values()]
}

/** For each face, its edges and the face on the other side (−1 if none). */
export function faceEdges(mesh: Mesh, edges: Edge[]) {
  const out: { a: number; b: number; other: number; sharp: boolean }[][] = mesh.faces.map(() => [])
  for (const e of edges) {
    for (const fi of e.faces) out[fi].push({ a: e.a, b: e.b, other: e.faces.find((g) => g !== fi) ?? -1, sharp: e.sharp })
  }
  return out
}

/** Even-odd point-in-polygon test. */
export function insideLoop(p: V2, poly: V2[]) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}

export interface Drawn {
  visible: [V2, V2][]
  hidden: [V2, V2][]
  centre: [V2, V2][]
  box: { x0: number; x1: number; y0: number; y1: number }
}

/** Draw the mesh as seen along one view direction, with hidden lines found by testing points along each edge. */
export function drawView(mesh: Mesh, edges: Edge[], view: ViewDir): Drawn {
  const { dir, u, v } = view
  const flat = mesh.vertices.map((p) => [dot(p, u), dot(p, v)] as V2)
  const depth = mesh.vertices.map((p) => dot(p, dir))
  const xs = flat.map((p) => p[0])
  const ys = flat.map((p) => p[1])
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  const size = Math.max(box.x1 - box.x0, box.y1 - box.y0) || 1
  const eps = size * 1e-4

  const faces = mesh.faces.map((f) => {
    const nd = dot(f.n, dir)
    const loops = [f.loop, ...(f.holes ?? [])].map((l) => l.map((i) => flat[i]))
    const px = loops[0].map((p) => p[0])
    const py = loops[0].map((p) => p[1])
    return {
      front: nd > 1e-6,
      nd,
      n: f.n,
      c: dot(f.n, mesh.vertices[f.loop[0]]),
      loops,
      x0: Math.min(...px),
      x1: Math.max(...px),
      y0: Math.min(...py),
      y1: Math.max(...py),
    }
  })
  const occluders = faces.filter((f) => f.front)

  const hiddenAt = (p: V2, d: number) => {
    for (const f of occluders) {
      if (p[0] < f.x0 - eps || p[0] > f.x1 + eps || p[1] < f.y0 - eps || p[1] > f.y1 + eps) continue
      // Depth of the face's plane at this point on the paper.
      const at = (f.c - (f.n[0] * (p[0] * u[0] + p[1] * v[0]) + f.n[1] * (p[0] * u[1] + p[1] * v[1]) + f.n[2] * (p[0] * u[2] + p[1] * v[2]))) / f.nd
      if (at <= d + eps) continue
      if (!insideLoop(p, f.loops[0])) continue
      if (f.loops.slice(1).some((h) => insideLoop(p, h))) continue
      return true
    }
    return false
  }

  const visible: [V2, V2][] = []
  const hidden: [V2, V2][] = []
  for (const e of edges) {
    const [f0, f1] = e.faces
    const silhouette = f1 !== undefined && faces[f0].front !== faces[f1].front
    if (!e.sharp && !silhouette) continue
    const A = flat[e.a]
    const B = flat[e.b]
    const len = Math.hypot(B[0] - A[0], B[1] - A[1])
    if (len < size * 1e-6) continue
    const n = Math.min(64, Math.max(1, Math.ceil(len / (size / 90))))
    let runStart = 0
    let runHidden: boolean | null = null
    const at = (t: number): V2 => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]
    for (let i = 0; i <= n; i++) {
      let h: boolean | null = null
      if (i < n) {
        const t = (i + 0.5) / n
        h = hiddenAt(at(t), depth[e.a] + (depth[e.b] - depth[e.a]) * t)
      }
      if (h !== runHidden) {
        if (runHidden !== null) (runHidden ? hidden : visible).push([at(runStart / n), at(i / n)])
        runStart = i
        runHidden = h
      }
    }
  }

  // Centre lines: through the axis of each round feature.
  const centre: [V2, V2][] = []
  for (const ax of mesh.axes) {
    const c: V2 = [dot(ax.at, u), dot(ax.at, v)]
    if (Math.abs(dot(ax.dir, dir)) > 0.99) {
      // Looking straight down the axis: a cross through the centre.
      const r = ax.r * 1.18
      centre.push([[c[0] - r, c[1]], [c[0] + r, c[1]]], [[c[0], c[1] - r], [c[0], c[1] + r]])
    } else {
      const along = mesh.vertices.map((p) => dot(p, ax.dir))
      const lo = Math.min(...along)
      const hi = Math.max(...along)
      const pad = (hi - lo) * 0.08 + ax.r * 0.1
      const d2: V2 = [dot(ax.dir, u), dot(ax.dir, v)]
      centre.push([
        [c[0] + d2[0] * (lo - pad), c[1] + d2[1] * (lo - pad)],
        [c[0] + d2[0] * (hi + pad), c[1] + d2[1] * (hi + pad)],
      ])
    }
  }
  return { visible, hidden, centre, box }
}
