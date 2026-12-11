// 3D solids for BoardOS: build them, turn them, take them apart, unfold them
// and slice them with a plane. Pure geometry; drawn as SVG by solid-tool.tsx.
// Every solid here is convex, which keeps slicing exact and simple.

export type V3 = [number, number, number]
export type V2 = [number, number]

export type SolidKind = 'cube' | 'cuboid' | 'pyramid' | 'prism' | 'cylinder' | 'cone' | 'sphere'

/** Sizes in cm. What a, b and c mean depends on the solid (see DIM_FIELDS). */
export interface Dims {
  a: number
  b: number
  c: number
}

export interface Solid {
  kind: SolidKind
  vertices: V3[]
  faces: number[][]
  /** Curved solids hide the seams between their small faces. */
  curved: boolean
  /** Corner letters (A, B, C…) for solids with corners. */
  letters: string[]
}

export const SOLIDS: { kind: SolidKind; name: string; colour: string }[] = [
  { kind: 'cube', name: 'Cube', colour: '#38bdf8' },
  { kind: 'cuboid', name: 'Cuboid', colour: '#4ade80' },
  { kind: 'pyramid', name: 'Square pyramid', colour: '#fb923c' },
  { kind: 'prism', name: 'Triangular prism', colour: '#c084fc' },
  { kind: 'cylinder', name: 'Cylinder', colour: '#f472b6' },
  { kind: 'cone', name: 'Cone', colour: '#facc15' },
  { kind: 'sphere', name: 'Sphere', colour: '#2dd4bf' },
]

export const DIM_FIELDS: Record<SolidKind, { key: keyof Dims; label: string }[]> = {
  cube: [{ key: 'a', label: 'Side' }],
  cuboid: [
    { key: 'a', label: 'Length' },
    { key: 'b', label: 'Width' },
    { key: 'c', label: 'Height' },
  ],
  pyramid: [
    { key: 'a', label: 'Base side' },
    { key: 'c', label: 'Height' },
  ],
  prism: [
    { key: 'a', label: 'Triangle side' },
    { key: 'b', label: 'Length' },
  ],
  cylinder: [
    { key: 'a', label: 'Radius' },
    { key: 'c', label: 'Height' },
  ],
  cone: [
    { key: 'a', label: 'Radius' },
    { key: 'c', label: 'Height' },
  ],
  sphere: [{ key: 'a', label: 'Radius' }],
}

export const DEFAULT_DIMS: Record<SolidKind, Dims> = {
  cube: { a: 4, b: 4, c: 4 },
  cuboid: { a: 6, b: 3, c: 4 },
  pyramid: { a: 6, b: 6, c: 5 },
  prism: { a: 4, b: 7, c: 4 },
  cylinder: { a: 3, b: 3, c: 7 },
  cone: { a: 3, b: 3, c: 6 },
  sphere: { a: 3.5, b: 3.5, c: 3.5 },
}

/* ---------- Vector helpers ---------- */

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
export const unit = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

export function centroid(pts: V3[]): V3 {
  const s = pts.reduce<V3>((acc, p) => add(acc, p), [0, 0, 0])
  return scale(s, 1 / (pts.length || 1))
}

/** Normal of a flat polygon (Newell's method), any winding. */
export function normalOf(poly: V3[]): V3 {
  const n: V3 = [0, 0, 0]
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    n[0] += (a[1] - b[1]) * (a[2] + b[2])
    n[1] += (a[2] - b[2]) * (a[0] + b[0])
    n[2] += (a[0] - b[0]) * (a[1] + b[1])
  }
  return unit(n)
}

/* ---------- Building solids (centred on the origin, y up) ---------- */

const ring = (n: number, r: number, y: number): V3[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2
    return [r * Math.cos(t), y, r * Math.sin(t)] as V3
  })

const LETTERS = 'ABCDEFGHIJKL'.split('')

export function buildSolid(kind: SolidKind, d: Dims): Solid {
  switch (kind) {
    case 'cube':
    case 'cuboid': {
      const [l, w, h] = kind === 'cube' ? [d.a, d.a, d.a] : [d.a, d.b, d.c]
      const x = l / 2
      const y = h / 2
      const z = w / 2
      const vertices: V3[] = [
        [-x, -y, z], [x, -y, z], [x, -y, -z], [-x, -y, -z],
        [-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z],
      ]
      const faces = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
      return { kind, vertices, faces, curved: false, letters: LETTERS.slice(0, 8) }
    }
    case 'pyramid': {
      const x = d.a / 2
      const y = d.c / 2
      const vertices: V3[] = [[-x, -y, x], [x, -y, x], [x, -y, -x], [-x, -y, -x], [0, y, 0]]
      const faces = [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]]
      return { kind, vertices, faces, curved: false, letters: LETTERS.slice(0, 5) }
    }
    case 'prism': {
      const t = (d.a * Math.sqrt(3)) / 2
      const z = d.b / 2
      const tri: V2[] = [[-d.a / 2, -t / 3], [d.a / 2, -t / 3], [0, (2 * t) / 3]]
      const vertices: V3[] = [...tri.map(([px, py]) => [px, py, z] as V3), ...tri.map(([px, py]) => [px, py, -z] as V3)]
      const faces = [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]]
      return { kind, vertices, faces, curved: false, letters: LETTERS.slice(0, 6) }
    }
    case 'cylinder': {
      const n = 40
      const vertices = [...ring(n, d.a, -d.c / 2), ...ring(n, d.a, d.c / 2)]
      const faces = [
        Array.from({ length: n }, (_, i) => i),
        Array.from({ length: n }, (_, i) => n + i),
        ...Array.from({ length: n }, (_, i) => [i, (i + 1) % n, n + ((i + 1) % n), n + i]),
      ]
      return { kind, vertices, faces, curved: true, letters: [] }
    }
    case 'cone': {
      const n = 40
      const vertices: V3[] = [...ring(n, d.a, -d.c / 2), [0, d.c / 2, 0]]
      const faces = [
        Array.from({ length: n }, (_, i) => i),
        ...Array.from({ length: n }, (_, i) => [i, (i + 1) % n, n]),
      ]
      return { kind, vertices, faces, curved: true, letters: [] }
    }
    case 'sphere': {
      const lat = 14
      const lon = 24
      const vertices: V3[] = [[0, d.a, 0]]
      for (let i = 1; i < lat; i++) {
        const phi = (i / lat) * Math.PI
        for (let j = 0; j < lon; j++) {
          const th = (j / lon) * Math.PI * 2
          vertices.push([d.a * Math.sin(phi) * Math.cos(th), d.a * Math.cos(phi), d.a * Math.sin(phi) * Math.sin(th)])
        }
      }
      vertices.push([0, -d.a, 0])
      const bottom = vertices.length - 1
      const at = (i: number, j: number) => 1 + (i - 1) * lon + (j % lon)
      const faces: number[][] = []
      for (let j = 0; j < lon; j++) faces.push([0, at(1, j), at(1, j + 1)])
      for (let i = 1; i < lat - 1; i++) {
        for (let j = 0; j < lon; j++) faces.push([at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)])
      }
      for (let j = 0; j < lon; j++) faces.push([at(lat - 1, j), at(lat - 1, j + 1), bottom])
      return { kind, vertices, faces, curved: true, letters: [] }
    }
  }
}

/** Faces as lists of points, each wound so its normal points outwards. */
export function polygonsOf(solid: Solid): V3[][] {
  const c = centroid(solid.vertices)
  return solid.faces.map((f) => {
    const poly = f.map((i) => solid.vertices[i])
    const n = normalOf(poly)
    return dot(n, sub(centroid(poly), c)) < 0 ? [...poly].reverse() : poly
  })
}

/* ---------- Facts and formulas (π = 22/7, as in Nigerian textbooks) ---------- */

const PI = 22 / 7
const r2 = (n: number) => Math.round(n * 100) / 100
const n2 = (n: number) => String(r2(n))

export interface Facts {
  faces: string
  edges: string
  vertices: string
  /** Euler's rule F + V − E = 2, for solids with flat faces only. */
  euler?: string
  area: { value: number; working: string }
  volume: { value: number; working: string }
}

export function factsOf(kind: SolidKind, d: Dims): Facts {
  const { a, b, c } = d
  switch (kind) {
    case 'cube':
      return {
        faces: '6 squares', edges: '12', vertices: '8', euler: '6 + 8 − 12 = 2',
        area: { value: 6 * a * a, working: `6s² = 6 × ${a}² = ${n2(6 * a * a)}` },
        volume: { value: a ** 3, working: `s³ = ${a}³ = ${n2(a ** 3)}` },
      }
    case 'cuboid':
      return {
        faces: '6 rectangles', edges: '12', vertices: '8', euler: '6 + 8 − 12 = 2',
        area: { value: 2 * (a * b + a * c + b * c), working: `2(lw + lh + wh) = 2(${a}×${b} + ${a}×${c} + ${b}×${c}) = ${n2(2 * (a * b + a * c + b * c))}` },
        volume: { value: a * b * c, working: `l × w × h = ${a} × ${b} × ${c} = ${n2(a * b * c)}` },
      }
    case 'pyramid': {
      const slant = Math.hypot(c, a / 2)
      return {
        faces: '1 square + 4 triangles', edges: '8', vertices: '5', euler: '5 + 5 − 8 = 2',
        area: { value: a * a + 2 * a * slant, working: `s² + 2sl, slant l = √(h² + (s/2)²) = ${n2(slant)} → ${a}² + 2×${a}×${n2(slant)} = ${n2(a * a + 2 * a * slant)}` },
        volume: { value: (a * a * c) / 3, working: `⅓ × s² × h = ⅓ × ${a}² × ${c} = ${n2((a * a * c) / 3)}` },
      }
    }
    case 'prism': {
      const tri = (Math.sqrt(3) / 4) * a * a
      return {
        faces: '2 triangles + 3 rectangles', edges: '9', vertices: '6', euler: '5 + 6 − 9 = 2',
        area: { value: 2 * tri + 3 * a * b, working: `2 × (√3/4)s² + 3sl = 2 × ${n2(tri)} + 3 × ${a} × ${b} = ${n2(2 * tri + 3 * a * b)}` },
        volume: { value: tri * b, working: `triangle area × length = ${n2(tri)} × ${b} = ${n2(tri * b)}` },
      }
    }
    case 'cylinder':
      return {
        faces: '2 flat circles + 1 curved face', edges: '2 (curved)', vertices: '0',
        area: { value: 2 * PI * a * a + 2 * PI * a * c, working: `2πr² + 2πrh = 2 × 22/7 × ${a}² + 2 × 22/7 × ${a} × ${c} = ${n2(2 * PI * a * a + 2 * PI * a * c)}` },
        volume: { value: PI * a * a * c, working: `πr²h = 22/7 × ${a}² × ${c} = ${n2(PI * a * a * c)}` },
      }
    case 'cone': {
      const slant = Math.hypot(a, c)
      return {
        faces: '1 flat circle + 1 curved face', edges: '1 (curved)', vertices: '1 (the apex)',
        area: { value: PI * a * a + PI * a * slant, working: `πr² + πrl, slant l = √(r² + h²) = ${n2(slant)} → ${n2(PI * a * a + PI * a * slant)}` },
        volume: { value: (PI * a * a * c) / 3, working: `⅓πr²h = ⅓ × 22/7 × ${a}² × ${c} = ${n2((PI * a * a * c) / 3)}` },
      }
    }
    case 'sphere':
      return {
        faces: '1 curved face', edges: '0', vertices: '0',
        area: { value: 4 * PI * a * a, working: `4πr² = 4 × 22/7 × ${a}² = ${n2(4 * PI * a * a)}` },
        volume: { value: (4 / 3) * PI * a ** 3, working: `⁴⁄₃πr³ = ⁴⁄₃ × 22/7 × ${a}³ = ${n2((4 / 3) * PI * a ** 3)}` },
      }
  }
}

/* ---------- Slicing ---------- */

export interface Plane {
  /** Unit normal. */
  n: V3
  /** Points p on the plane have n·p = d. */
  d: number
}

/** A plane from a tilt (0° flat, 90° upright) and a turn around the upright axis. */
export function planeFrom(tiltDeg: number, turnDeg: number): V3 {
  const t = (tiltDeg * Math.PI) / 180
  const r = (turnDeg * Math.PI) / 180
  return unit([Math.sin(t) * Math.cos(r), Math.cos(t), Math.sin(t) * Math.sin(r)])
}

/** How far along the normal the solid reaches, so a slider can sweep it. */
export function reach(solid: Solid, n: V3): [number, number] {
  const ds = solid.vertices.map((v) => dot(v, n))
  return [Math.min(...ds), Math.max(...ds)]
}

/** Clip one polygon to the side of the plane where sign·(n·p − d) ≥ 0. */
function clip(poly: V3[], plane: Plane, sign: 1 | -1): V3[] {
  const out: V3[] = []
  const side = (p: V3) => sign * (dot(plane.n, p) - plane.d)
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const sa = side(a)
    const sb = side(b)
    if (sa >= 0) out.push(a)
    if ((sa >= 0) !== (sb >= 0)) {
      const t = sa / (sa - sb)
      out.push(add(a, scale(sub(b, a), t)))
    }
  }
  return out
}

/** Two vectors across the plane, for flat (2D) coordinates on it. */
export function planeAxes(n: V3): [V3, V3] {
  const helper: V3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const u = unit(cross(helper, n))
  return [u, cross(n, u)]
}

export interface Slice {
  /** The cut face, in 3D. Empty when the plane misses the solid. */
  section: V3[]
  /** The same face flattened onto the plane: true lengths and angles. */
  flat: V2[]
  below: V3[][]
  above: V3[][]
}

export function slice(solid: Solid, plane: Plane): Slice {
  const polys = polygonsOf(solid)
  const below = polys.map((p) => clip(p, plane, -1)).filter((p) => p.length >= 3)
  const above = polys.map((p) => clip(p, plane, 1)).filter((p) => p.length >= 3)

  // Where the plane crosses each edge.
  const eps = 1e-9
  const hits: V3[] = []
  const seen = new Set<string>()
  const addHit = (p: V3) => {
    const k = p.map((v) => Math.round(v * 1e4)).join(',')
    if (!seen.has(k)) {
      seen.add(k)
      hits.push(p)
    }
  }
  for (const f of solid.faces) {
    for (let i = 0; i < f.length; i++) {
      const a = solid.vertices[f[i]]
      const b = solid.vertices[f[(i + 1) % f.length]]
      const sa = dot(plane.n, a) - plane.d
      const sb = dot(plane.n, b) - plane.d
      if (Math.abs(sa) < eps) addHit(a)
      else if (sa * sb < 0) addHit(add(a, scale(sub(b, a), sa / (sa - sb))))
    }
  }
  if (hits.length < 3) return { section: [], flat: [], below, above }

  const [u, v] = planeAxes(plane.n)
  const c = centroid(hits)
  const sorted = hits
    .map((p) => ({ p, ang: Math.atan2(dot(sub(p, c), v), dot(sub(p, c), u)) }))
    .sort((x, y) => x.ang - y.ang)
    .map((h) => h.p)
  const flat = sorted.map((p) => [dot(p, u), dot(p, v)] as V2)
  // The cut face closes both halves.
  return { section: sorted, flat, below: [...below, [...sorted].reverse()], above: [...above, sorted] }
}

/* ---------- Naming and measuring a cross-section ---------- */

export interface SectionInfo {
  name: string
  /** Straight-sided shapes only. */
  corners: V2[]
  sides: number[]
  angles: number[]
  area: number
  perimeter: number
  curved: boolean
}

const POLY_NAMES: Record<number, string> = {
  3: 'Triangle', 4: 'Quadrilateral', 5: 'Pentagon', 6: 'Hexagon', 7: 'Heptagon', 8: 'Octagon',
}

function shoelace(pts: V2[]) {
  let s = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % pts.length]
    s += a[0] * b[1] - b[0] * a[1]
  }
  return Math.abs(s) / 2
}

const d2 = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1])

function angleAt(prev: V2, cur: V2, next: V2) {
  const a = Math.atan2(prev[1] - cur[1], prev[0] - cur[0])
  const b = Math.atan2(next[1] - cur[1], next[0] - cur[0])
  let deg = Math.abs(a - b) * (180 / Math.PI)
  if (deg > 180) deg = 360 - deg
  return deg
}

const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b))

/** Are sides i→i+1 and j→j+1 parallel? */
function parallel(p: V2[], i: number, j: number) {
  const n = p.length
  const a = [p[(i + 1) % n][0] - p[i][0], p[(i + 1) % n][1] - p[i][1]]
  const b = [p[(j + 1) % n][0] - p[j][0], p[(j + 1) % n][1] - p[j][1]]
  const crossAB = a[0] * b[1] - a[1] * b[0]
  return Math.abs(crossAB) < 0.02 * Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1])
}

export function describeSection(flat: V2[]): SectionInfo | null {
  if (flat.length < 3) return null
  const area = shoelace(flat)
  let perimeter = 0
  for (let i = 0; i < flat.length; i++) perimeter += d2(flat[i], flat[(i + 1) % flat.length])

  // Drop corners where the outline barely turns (they come from curved faces).
  const corners = flat.filter((p, i) => {
    const turn = 180 - angleAt(flat[(i - 1 + flat.length) % flat.length], p, flat[(i + 1) % flat.length])
    return turn > 2
  })
  const sidesOf = (pts: V2[]) => pts.map((p, i) => d2(p, pts[(i + 1) % pts.length]))

  if (corners.length > 8) {
    // A curved outline: circle, ellipse or a mix of curve and straight edges.
    const sides = sidesOf(corners)
    const longest = Math.max(...sides)
    if (longest > perimeter * 0.12) return { name: 'Curved shape with straight edges', corners: [], sides: [], angles: [], area, perimeter, curved: true }
    const c: V2 = [corners.reduce((s, p) => s + p[0], 0) / corners.length, corners.reduce((s, p) => s + p[1], 0) / corners.length]
    const radii = corners.map((p) => d2(p, c))
    const round = Math.min(...radii) / Math.max(...radii) > 0.97
    return { name: round ? 'Circle' : 'Ellipse', corners: [], sides: [], angles: [], area, perimeter, curved: true }
  }

  const n = corners.length
  const sides = sidesOf(corners)
  const angles = corners.map((p, i) => angleAt(corners[(i - 1 + n) % n], p, corners[(i + 1) % n]))
  const allSides = sides.every((s) => near(s, sides[0], 0.02))
  const right = (deg: number) => Math.abs(deg - 90) < 1
  let name = POLY_NAMES[n] ?? `${n}-sided shape`

  if (n === 3) {
    const pairs = [near(sides[0], sides[1], 0.02), near(sides[1], sides[2], 0.02), near(sides[0], sides[2], 0.02)]
    const kind = allSides ? 'Equilateral' : pairs.some(Boolean) ? 'Isosceles' : 'Scalene'
    name = angles.some(right) ? (kind === 'Isosceles' ? 'Right-angled isosceles triangle' : 'Right-angled triangle') : `${kind} triangle`
  } else if (n === 4) {
    const p0 = parallel(corners, 0, 2)
    const p1 = parallel(corners, 1, 3)
    if (angles.every(right)) name = allSides ? 'Square' : 'Rectangle'
    else if (allSides) name = 'Rhombus'
    else if (p0 && p1) name = 'Parallelogram'
    else if (p0 || p1) name = 'Trapezium'
    else if ((near(sides[0], sides[1], 0.02) && near(sides[2], sides[3], 0.02)) || (near(sides[1], sides[2], 0.02) && near(sides[3], sides[0], 0.02))) name = 'Kite'
  } else if (allSides && angles.every((a) => near(a, angles[0], 0.02))) {
    name = `Regular ${name.toLowerCase()}`
  }
  return { name, corners, sides, angles, area, perimeter, curved: false }
}

/* ---------- Nets (flat patterns that fold into the solid) ---------- */

export type NetPiece =
  | { kind: 'poly'; pts: V2[]; label?: string }
  | { kind: 'circle'; c: V2; r: number; label?: string }
  | { kind: 'sector'; c: V2; r: number; from: number; to: number; label?: string }

export function netOf(kind: SolidKind, d: Dims): NetPiece[] | null {
  const rect = (x: number, y: number, w: number, h: number, label?: string): NetPiece => ({
    kind: 'poly',
    pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]],
    label,
  })
  switch (kind) {
    case 'cube':
    case 'cuboid': {
      const [l, w, h] = kind === 'cube' ? [d.a, d.a, d.a] : [d.a, d.b, d.c]
      // A cross: four side faces in a row, top and bottom on the second one.
      return [
        rect(0, w, w, h, `${w} × ${h}`),
        rect(w, w, l, h, `${l} × ${h}`),
        rect(w + l, w, w, h, `${w} × ${h}`),
        rect(2 * w + l, w, l, h, `${l} × ${h}`),
        rect(w, 0, l, w, `${l} × ${w}`),
        rect(w, w + h, l, w, `${l} × ${w}`),
      ]
    }
    case 'pyramid': {
      const s = d.a
      const slant = Math.hypot(d.c, s / 2)
      const sq = rect(slant, slant, s, s, `${s} × ${s}`)
      const o = slant
      return [
        sq,
        { kind: 'poly', pts: [[o, o], [o + s, o], [o + s / 2, 0]] },
        { kind: 'poly', pts: [[o + s, o], [o + s, o + s], [o + s + slant, o + s / 2]] },
        { kind: 'poly', pts: [[o + s, o + s], [o, o + s], [o + s / 2, o + s + slant]] },
        { kind: 'poly', pts: [[o, o + s], [o, o], [0, o + s / 2]], label: `slant ${r2(slant)}` },
      ]
    }
    case 'prism': {
      const s = d.a
      const L = d.b
      const t = (s * Math.sqrt(3)) / 2
      return [
        rect(0, t, s, L, `${s} × ${L}`),
        rect(s, t, s, L, `${s} × ${L}`),
        rect(2 * s, t, s, L, `${s} × ${L}`),
        { kind: 'poly', pts: [[s, t], [2 * s, t], [1.5 * s, 0]] },
        { kind: 'poly', pts: [[s, t + L], [2 * s, t + L], [1.5 * s, t + L + t]] },
      ]
    }
    case 'cylinder': {
      const r = d.a
      const w = 2 * PI * r
      return [
        rect(0, 2 * r, w, d.c, `2πr = ${r2(w)} by h = ${d.c}`),
        { kind: 'circle', c: [w / 2, r], r, label: `r = ${r}` },
        { kind: 'circle', c: [w / 2, 3 * r + d.c], r },
      ]
    }
    case 'cone': {
      const r = d.a
      const slant = Math.hypot(r, d.c)
      const sweep = (r / slant) * Math.PI * 2
      const mid = Math.PI / 2
      return [
        { kind: 'sector', c: [slant, 0], r: slant, from: mid - sweep / 2, to: mid + sweep / 2, label: `${r2((sweep * 180) / Math.PI)}° sector, l = ${r2(slant)}` },
        { kind: 'circle', c: [slant, slant + r + 0.3], r, label: `r = ${r}` },
      ]
    }
    case 'sphere':
      return null
  }
}

/* ---------- Labels ---------- */

/**
 * What to label on a solid, as a teacher would on the board: measurements
 * (a dimension line with its length) and named parts (a pointer to a face,
 * edge, corner or curved surface). Each label lists every place it could go
 * (all four parallel edges, all the faces): the view picks the clearest one
 * for the way the solid is turned, so labels stay on the outline and in front.
 */
export type SolidLabel =
  | { type: 'measure'; edges: [V3, V3][]; text: string; inside?: boolean }
  | { type: 'part'; at: V3[]; text: string }

const cm = (n: number) => `${n2(n)} cm`
const around = (n: number, r: number, y: number): V3[] =>
  Array.from({ length: n }, (_, i) => [r * Math.cos((i / n) * Math.PI * 2), y, r * Math.sin((i / n) * Math.PI * 2)] as V3)
const mid = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]

export function labelsOf(kind: SolidKind, d: Dims): SolidLabel[] {
  const solid = buildSolid(kind, d)
  const v = solid.vertices
  const edgesOf = (faces: number[][]) => {
    const seen = new Set<string>()
    const out: [V3, V3][] = []
    for (const f of faces)
      for (let i = 0; i < f.length; i++) {
        const a = f[i]
        const b = f[(i + 1) % f.length]
        const key = a < b ? `${a}-${b}` : `${b}-${a}`
        if (!seen.has(key)) {
          seen.add(key)
          out.push([v[a], v[b]])
        }
      }
    return out
  }
  const faceCentres = (faces: number[][]) => faces.map((f) => centroid(f.map((i) => v[i])))
  // Edges running along one axis (0 = x, 1 = y, 2 = z).
  const along = (axis: number) =>
    edgesOf(solid.faces).filter(([a, b]) => [0, 1, 2].every((k) => k === axis || Math.abs(a[k] - b[k]) < 1e-9))

  switch (kind) {
    case 'cube':
    case 'cuboid': {
      const [l, w, h] = kind === 'cube' ? [d.a, d.a, d.a] : [d.a, d.b, d.c]
      const names = kind === 'cube' ? ['side', 'side', 'side'] : ['length', 'width', 'height']
      return [
        { type: 'measure', edges: along(0), text: `${names[0]} ${cm(l)}` },
        { type: 'measure', edges: along(2), text: `${names[1]} ${cm(w)}` },
        { type: 'measure', edges: along(1), text: `${names[2]} ${cm(h)}` },
        { type: 'part', at: faceCentres(solid.faces), text: kind === 'cube' ? 'Face (square)' : 'Face (rectangle)' },
        { type: 'part', at: v.slice(4), text: 'Vertex (corner)' },
      ]
    }
    case 'pyramid': {
      const x = d.a / 2
      const y = d.c / 2
      const slant = Math.hypot(d.c, x)
      return [
        { type: 'measure', edges: edgesOf([solid.faces[0]]), text: `base ${cm(d.a)}` },
        { type: 'measure', edges: [[[0, -y, 0], [0, y, 0]]], text: `height ${cm(d.c)}`, inside: true },
        { type: 'part', at: [v[4]], text: 'Apex' },
        { type: 'part', at: faceCentres(solid.faces.slice(1)), text: `Triangular face · slant ${cm(slant)}` },
        { type: 'part', at: [[0, -y, 0]], text: 'Square base' },
      ]
    }
    case 'prism': {
      return [
        { type: 'measure', edges: edgesOf(solid.faces.slice(0, 2)), text: `side ${cm(d.a)}` },
        { type: 'measure', edges: along(2), text: `length ${cm(d.b)}` },
        { type: 'part', at: faceCentres(solid.faces.slice(0, 2)), text: 'Triangular face' },
        { type: 'part', at: faceCentres(solid.faces.slice(2)), text: 'Rectangular face' },
      ]
    }
    case 'cylinder': {
      const r = d.a
      const y = d.c / 2
      return [
        { type: 'measure', edges: around(12, r, y).map((p) => [[0, y, 0], p] as [V3, V3]), text: `radius ${cm(r)}`, inside: true },
        { type: 'measure', edges: around(12, r, 0).map((p) => [[p[0], -y, p[2]], [p[0], y, p[2]]] as [V3, V3]), text: `height ${cm(d.c)}` },
        { type: 'part', at: around(12, r, 0), text: 'Curved surface' },
        { type: 'part', at: [[0, y, 0], [0, -y, 0]], text: 'Circular face' },
      ]
    }
    case 'cone': {
      const r = d.a
      const y = d.c / 2
      return [
        { type: 'measure', edges: around(12, r, -y).map((p) => [[0, -y, 0], p] as [V3, V3]), text: `radius ${cm(r)}`, inside: true },
        { type: 'measure', edges: [[[0, -y, 0], [0, y, 0]]], text: `height ${cm(d.c)}`, inside: true },
        { type: 'measure', edges: around(12, r, -y).map((p) => [p, [0, y, 0]] as [V3, V3]), text: `slant ${cm(Math.hypot(r, d.c))}` },
        { type: 'part', at: [[0, y, 0]], text: 'Apex' },
        { type: 'part', at: around(12, r / 2, 0), text: 'Curved surface' },
        { type: 'part', at: [[0, -y, 0]], text: 'Circular base' },
      ]
    }
    case 'sphere': {
      const r = d.a
      return [
        { type: 'measure', edges: around(12, r, 0).map((p) => [[0, 0, 0], p] as [V3, V3]), text: `radius ${cm(r)}`, inside: true },
        { type: 'part', at: [[0, 0, 0]], text: 'Centre' },
        { type: 'part', at: around(12, r * 0.7, r * 0.7), text: 'Curved surface' },
      ]
    }
  }
}

/** The middle of an edge, for picking where a label goes. */
export const edgeMiddle = (e: [V3, V3]) => mid(e[0], e[1])
