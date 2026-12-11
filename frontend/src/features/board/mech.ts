// Engineering parts for BoardOS: steel sections, turned parts and machine
// parts, built as meshes a technical-drawing class can turn, draw in
// orthographic views and section. Pure geometry and numbers; drawn by
// mech-tool.tsx. Sizes are in millimetres, as on an engineering drawing.
import type { Fn } from './expr'
import type { V2, V3 } from './solids'

export type PartKind = 'ibeam' | 'channel' | 'angle' | 'tee' | 'tube' | 'shaft' | 'bush' | 'nut' | 'gear' | 'revolve' | 'sketch'
export type PartDims = Record<string, number>

export interface Field {
  key: string
  label: string
  min: number
  max: number
  step: number
}

export interface PartDef {
  kind: PartKind
  name: string
  group: 'Steel sections' | 'Turned parts' | 'Machine parts' | 'From the graph' | 'From the board'
  blurb: string
  fields: Field[]
  defaults: PartDims
}

const f = (key: string, label: string, min: number, max: number, step = 1): Field => ({ key, label, min, max, step })

export const PARTS: PartDef[] = [
  {
    kind: 'ibeam',
    name: 'I-beam',
    group: 'Steel sections',
    blurb: 'A universal beam. The flanges take the bending; the web takes the shear.',
    fields: [f('D', 'Depth D', 40, 600), f('B', 'Flange width B', 30, 400), f('T', 'Flange thickness T', 2, 60), f('t', 'Web thickness t', 2, 60), f('L', 'Length L', 50, 3000, 10)],
    defaults: { D: 200, B: 100, T: 12, t: 8, L: 600 },
  },
  {
    kind: 'channel',
    name: 'Channel',
    group: 'Steel sections',
    blurb: 'A C-section: a web with two flanges on one side. Used for frames and purlins.',
    fields: [f('D', 'Depth D', 30, 500), f('B', 'Flange width B', 20, 200), f('T', 'Flange thickness T', 2, 40), f('t', 'Web thickness t', 2, 40), f('L', 'Length L', 50, 3000, 10)],
    defaults: { D: 150, B: 75, T: 10, t: 6, L: 500 },
  },
  {
    kind: 'angle',
    name: 'Angle',
    group: 'Steel sections',
    blurb: 'An L-section with two legs at 90°. Used for brackets, frames and towers.',
    fields: [f('A', 'Upright leg A', 20, 300), f('B', 'Flat leg B', 20, 300), f('t', 'Thickness t', 2, 40), f('L', 'Length L', 50, 3000, 10)],
    defaults: { A: 100, B: 75, t: 10, L: 400 },
  },
  {
    kind: 'tee',
    name: 'T-section',
    group: 'Steel sections',
    blurb: 'A flange on top of a stem. Its centroid sits closer to the flange.',
    fields: [f('B', 'Flange width B', 20, 400), f('D', 'Depth D', 20, 400), f('T', 'Flange thickness T', 2, 60), f('t', 'Stem thickness t', 2, 60), f('L', 'Length L', 50, 3000, 10)],
    defaults: { B: 120, D: 100, T: 12, t: 10, L: 400 },
  },
  {
    kind: 'tube',
    name: 'Tube',
    group: 'Turned parts',
    blurb: 'A hollow circular section: strong in twisting for its weight.',
    fields: [f('D', 'Outside diameter D', 10, 400), f('d', 'Inside diameter d', 2, 390), f('L', 'Length L', 10, 2000, 5)],
    defaults: { D: 60, d: 48, L: 200 },
  },
  {
    kind: 'shaft',
    name: 'Stepped shaft',
    group: 'Turned parts',
    blurb: 'Turned on a lathe. The shoulder locates a bearing or a gear.',
    fields: [f('D', 'Large diameter D', 10, 300), f('L1', 'Large length L₁', 5, 1000), f('d', 'Small diameter d', 5, 290), f('L2', 'Small length L₂', 5, 1000)],
    defaults: { D: 50, L1: 80, d: 30, L2: 70 },
  },
  {
    kind: 'bush',
    name: 'Flanged bush',
    group: 'Turned parts',
    blurb: 'A bearing sleeve with a flange that stops it sliding through its housing.',
    fields: [f('F', 'Flange diameter F', 20, 400), f('Ft', 'Flange thickness', 2, 100), f('D', 'Body diameter D', 10, 390), f('Lb', 'Body length', 5, 500), f('d', 'Bore d', 2, 380)],
    defaults: { F: 80, Ft: 12, D: 50, Lb: 50, d: 30 },
  },
  {
    kind: 'nut',
    name: 'Hex nut',
    group: 'Machine parts',
    blurb: 'Six flats for a spanner. Size is given across the flats.',
    fields: [f('s', 'Across flats s', 6, 120), f('m', 'Thickness m', 2, 100), f('d', 'Hole d', 2, 100)],
    defaults: { s: 30, m: 16, d: 20 },
  },
  {
    kind: 'gear',
    name: 'Spur gear',
    group: 'Machine parts',
    blurb: 'Involute teeth, 20° pressure angle. Everything follows from the module and the number of teeth.',
    fields: [f('m', 'Module m', 1, 12, 0.5), f('N', 'Teeth N', 8, 60), f('b', 'Face width b', 2, 200), f('d', 'Bore d', 2, 300)],
    defaults: { m: 4, N: 20, b: 20, d: 20 },
  },
]

export const REVOLVE_DEF: PartDef = {
  kind: 'revolve',
  name: 'Solid of revolution',
  group: 'From the graph',
  blurb: 'A curve from the graph, spun a full turn round the x-axis.',
  fields: [],
  defaults: {},
}

export const SKETCH_DEF: PartDef = {
  kind: 'sketch',
  name: 'Sketched part',
  group: 'From the board',
  blurb: 'Drawn on the board, neatened like a CAD sketch, then extruded or revolved.',
  fields: [f('W', 'Overall width W', 5, 3000), f('L', 'Thickness (extrude)', 1, 3000)],
  defaults: { W: 120, L: 30 },
}

/** A part sketched on the board (board pixels, y down), as read by sketch.ts. */
export interface SketchSource {
  id: number
  outer: V2[]
  holes: V2[][]
  holeRound: boolean[]
  /** Separate pieces drawn beside the main outline (a car's wheels). Older saves have none. */
  parts?: V2[][]
  axis: { dir: 'h' | 'v'; at: number } | null
  raw: V2[][]
  /** A picture of the sketch, for the AI to read. */
  png: string | null
}

export interface SketchPart {
  source: SketchSource
  op: 'extrude' | 'revolve'
  name: string
}

/** A curve sent from the graph, to spin round the x-axis. */
export interface RevolveSource {
  id: number
  label: string
  fn: Fn
  a: number
  b: number
}

export interface Material {
  key: string
  name: string
  colour: string
  /** kg per cubic metre. */
  density: number
  spec: number
  shine: number
}

export const MATERIALS: Material[] = [
  { key: 'steel', name: 'Mild steel', colour: '#a9b2bc', density: 7850, spec: 0.5, shine: 22 },
  { key: 'aluminium', name: 'Aluminium', colour: '#d5dae0', density: 2700, spec: 0.55, shine: 30 },
  { key: 'brass', name: 'Brass', colour: '#d9ab52', density: 8500, spec: 0.6, shine: 26 },
  { key: 'copper', name: 'Copper', colour: '#cf7f4f', density: 8960, spec: 0.55, shine: 24 },
  { key: 'iron', name: 'Cast iron', colour: '#7f858c', density: 7200, spec: 0.18, shine: 10 },
  { key: 'nylon', name: 'Nylon', colour: '#ebe6d6', density: 1150, spec: 0.15, shine: 8 },
]

/** Keep sizes possible: a bore smaller than the outside, a web thinner than the flange… */
export function fixDims(kind: PartKind, d: PartDims): PartDims {
  const o = { ...d }
  const clamp = (k: string, lo: number, hi: number) => (o[k] = Math.max(lo, Math.min(hi, o[k])))
  switch (kind) {
    case 'ibeam':
      clamp('T', 1, o.D / 2 - 2)
      clamp('t', 1, o.B - 2)
      break
    case 'channel':
      clamp('T', 1, o.D / 2 - 2)
      clamp('t', 1, o.B - 2)
      break
    case 'angle':
      clamp('t', 1, Math.min(o.A, o.B) - 2)
      break
    case 'tee':
      clamp('T', 1, o.D - 2)
      clamp('t', 1, o.B - 2)
      break
    case 'tube':
      clamp('d', 1, o.D - 2)
      break
    case 'shaft':
      clamp('d', 2, o.D - 2)
      break
    case 'bush':
      clamp('D', 4, o.F - 4)
      clamp('d', 1, o.D - 2)
      break
    case 'nut':
      clamp('d', 1, o.s - 4)
      break
    case 'gear':
      o.N = Math.round(o.N)
      clamp('d', 1, o.m * (o.N - 2.5) - 2 * o.m)
      break
  }
  return o
}

/* ---------- Meshes ---------- */

export interface MFace {
  loop: number[]
  /** Holes through the face, e.g. the bore through a nut's face. */
  holes?: number[][]
  /** Outward normal. */
  n: V3
  tag: string
}

/** A centre line: the axis of something round. */
export interface Axis {
  at: V3
  dir: V3
  r: number
}

export interface Mesh {
  vertices: V3[]
  faces: MFace[]
  axes: Axis[]
  /** What each tagged surface is, with its area worked out. */
  info: Record<string, TagInfo>
}

export interface Line {
  label: string
  value: string
  working?: string
}

export interface TagInfo {
  name: string
  what: string
  lines: Line[]
}

const unit3 = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

function area2(p: V2[]) {
  let s = 0
  for (let i = 0; i < p.length; i++) {
    const a = p[i]
    const b = p[(i + 1) % p.length]
    s += a[0] * b[1] - b[0] * a[1]
  }
  return s / 2
}

const circle = (r: number, n = 48, c: V2 = [0, 0]): V2[] =>
  Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos((i / n) * Math.PI * 2), c[1] + r * Math.sin((i / n) * Math.PI * 2)] as V2)

/* ---------- Numbers, written for the board ---------- */

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' }

/** 1234.5 → "1,234.5"; big numbers as "2.66 × 10⁷". */
export function nice(n: number, dp = 2): string {
  if (!Number.isFinite(n)) return '—'
  const a = Math.abs(n)
  if (a >= 1e7) {
    const e = Math.floor(Math.log10(a))
    return `${(n / 10 ** e).toFixed(3)} × 10${String(e).split('').map((c) => SUP[c]).join('')}`
  }
  return n.toLocaleString('en-GB', { maximumFractionDigits: a >= 100 ? Math.min(dp, 1) : dp })
}

const mm = (n: number) => nice(n)

/* ---------- Extruding a profile along z ---------- */

interface ExtrudeTags {
  cap: string
  edges: string[]
  hole?: string
  /** Hole diameter, to write the bore's area as πdL. */
  holeD?: number
}

/**
 * Pushes an outline (with holes) out along z, centred on its own box, or on
 * `centre` when several pieces must line up (a sketched car and its wheels).
 */
function extrude(outer: V2[], holes: V2[][], L: number, tags: ExtrudeTags, units = 'mm', centre?: V2): Mesh {
  const xs = outer.map((p) => p[0])
  const ys = outer.map((p) => p[1])
  const cx = centre ? centre[0] : (Math.min(...xs) + Math.max(...xs)) / 2
  const cy = centre ? centre[1] : (Math.min(...ys) + Math.max(...ys)) / 2
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  // Long sides are cut into pieces so the far end draws behind the near end.
  const segs = Math.min(6, Math.max(1, Math.round(L / size)))
  const loops = [outer, ...holes].map((l) => l.map(([x, y]) => [x - cx, y - cy] as V2))
  const vertices: V3[] = []
  const start: number[] = []
  for (const loop of loops) {
    start.push(vertices.length)
    for (let s = 0; s <= segs; s++) {
      const z = -L / 2 + (L * s) / segs
      for (const [x, y] of loop) vertices.push([x, y, z])
    }
  }
  const at = (l: number, s: number, k: number) => start[l] + s * loops[l].length + (k % loops[l].length)
  const faces: MFace[] = []
  loops.forEach((loop, l) => {
    for (let k = 0; k < loop.length; k++) {
      const [x0, y0] = loop[k]
      const [x1, y1] = loop[(k + 1) % loop.length]
      const dx = x1 - x0
      const dy = y1 - y0
      const n = unit3(l === 0 ? [dy, -dx, 0] : [-dy, dx, 0])
      for (let s = 0; s < segs; s++) {
        faces.push({ loop: [at(l, s, k), at(l, s, k + 1), at(l, s + 1, k + 1), at(l, s + 1, k)], n, tag: l === 0 ? tags.edges[k] : (tags.hole ?? 'Hole') })
      }
    }
  })
  const cap = (s: number, n: V3) => ({
    loop: loops[0].map((_, k) => at(0, s, k)),
    holes: loops.slice(1).map((loop, i) => loop.map((_, k) => at(i + 1, s, k))),
    n,
    tag: tags.cap,
  })
  faces.push(cap(segs, [0, 0, 1]), cap(0, [0, 0, -1]))

  // What each surface is, with its area.
  const net = Math.abs(area2(outer)) - holes.reduce((s, h) => s + Math.abs(area2(h)), 0)
  const info: Record<string, TagInfo> = {}
  const sq = units === 'mm' ? 'mm²' : 'units²'
  info[tags.cap] = {
    name: tags.cap,
    what: DESCRIBE[tags.cap] ?? 'A flat face.',
    lines: [
      { label: 'How many', value: '2, one at each end' },
      { label: 'Area of each', value: `${mm(net)} ${sq}`, working: 'The area of the cross-section' },
    ],
  }
  const byTag = new Map<string, number[]>()
  outer.forEach((p, k) => {
    const q = outer[(k + 1) % outer.length]
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    byTag.set(tags.edges[k], [...(byTag.get(tags.edges[k]) ?? []), len])
  })
  for (const [tag, lens] of byTag) {
    const allSame = lens.every((x) => Math.abs(x - lens[0]) < 1e-6)
    const total = lens.reduce((s, x) => s + x, 0) * L
    info[tag] = {
      name: tag,
      what: DESCRIBE[tag] ?? 'A flat face along the length.',
      lines:
        allSame && lens.length < 12
          ? [
              { label: 'How many', value: String(lens.length) },
              { label: 'Size of each', value: `${mm(lens[0])} × ${mm(L)} ${units}` },
              { label: 'Area of each = width × length', value: `${mm(lens[0] * L)} ${sq}`, working: `${mm(lens[0])} × ${mm(L)} = ${mm(lens[0] * L)}` },
            ]
          : [
              { label: 'Total area = outline length × length', value: `${mm(total)} ${sq}`, working: `${mm(total / L)} × ${mm(L)} = ${mm(total)}` },
            ],
    }
  }
  if (holes.length && tags.hole) {
    const d = tags.holeD
    const around = holes.reduce((s, h) => s + h.reduce((t, p, i) => t + Math.hypot(h[(i + 1) % h.length][0] - p[0], h[(i + 1) % h.length][1] - p[1]), 0), 0)
    info[tags.hole] = {
      name: tags.hole,
      what: DESCRIBE[tags.hole] ?? 'A hole through the part.',
      lines: d
        ? [
            { label: 'Diameter', value: `${mm(d)} ${units}` },
            { label: 'Area inside = πdL', value: `${mm(Math.PI * d * L)} ${sq}`, working: `π × ${mm(d)} × ${mm(L)} = ${mm(Math.PI * d * L)}` },
          ]
        : [
            { label: 'How many', value: String(holes.length) },
            { label: 'Area inside = distance round × length', value: `${mm(around * L)} ${sq}`, working: `${mm(around)} × ${mm(L)}` },
          ],
    }
  }
  return { vertices, faces, axes: [], info }
}

/* ---------- Turning a profile round the x-axis ---------- */

/** profile: (x, r) points going anticlockwise, r ≥ 0. tags: one per edge. */
function revolve(profile: V2[], tags: string[], units = 'mm', n = 48): Mesh {
  const xs = profile.map((p) => p[0])
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2
  const vertices: V3[] = []
  const first: number[] = []
  const onAxis = profile.map((p) => p[1] < 1e-9)
  profile.forEach(([x, r], i) => {
    first.push(vertices.length)
    if (onAxis[i]) vertices.push([x - cx, 0, 0])
    else for (let j = 0; j < n; j++) vertices.push([x - cx, r * Math.cos((j / n) * Math.PI * 2), r * Math.sin((j / n) * Math.PI * 2)])
  })
  const at = (i: number, j: number) => (onAxis[i] ? first[i] : first[i] + (j % n))
  const faces: MFace[] = []
  const info: Record<string, TagInfo> = {}
  const sq = units === 'mm' ? 'mm²' : 'units²'
  const areas = new Map<string, { total: number; parts: string[]; count: number }>()

  for (let i = 0; i < profile.length; i++) {
    const k = (i + 1) % profile.length
    if (onAxis[i] && onAxis[k]) continue
    const [x0, r0] = profile[i]
    const [x1, r1] = profile[k]
    const dx = x1 - x0
    const dr = r1 - r0
    const l = Math.hypot(dx, dr) || 1
    const nx = dr / l
    const nr = -dx / l
    for (let j = 0; j < n; j++) {
      const m = ((j + 0.5) / n) * Math.PI * 2
      const loop = [at(i, j), at(k, j), at(k, j + 1), at(i, j + 1)].filter((v, idx, all) => all.indexOf(v) === idx)
      faces.push({ loop, n: unit3([nx, nr * Math.cos(m), nr * Math.sin(m)]), tag: tags[i] })
    }
    // Its area: a flat ring, a cylinder or a cone.
    let area: number
    let part: string
    if (Math.abs(dx) < 1e-9) {
      const R = Math.max(r0, r1)
      const r = Math.min(r0, r1)
      area = Math.PI * (R * R - r * r)
      part = r < 1e-9 ? `πr² = π × ${mm(R)}²` : `π(R² − r²) = π(${mm(R)}² − ${mm(r)}²)`
    } else if (Math.abs(dr) < 1e-9) {
      area = 2 * Math.PI * r0 * Math.abs(dx)
      part = `πdL = π × ${mm(2 * r0)} × ${mm(Math.abs(dx))}`
    } else {
      area = Math.PI * (r0 + r1) * l
      part = `π(r₁ + r₂) × slant`
    }
    const cur = areas.get(tags[i]) ?? { total: 0, parts: [], count: 0 }
    areas.set(tags[i], { total: cur.total + area, parts: [...cur.parts, part], count: cur.count + 1 })
  }
  for (const [tag, a] of areas) {
    info[tag] = {
      name: tag,
      what: DESCRIBE[tag] ?? 'A turned surface.',
      lines:
        a.count === 1
          ? [{ label: 'Area', value: `${mm(a.total)} ${sq}`, working: `${a.parts[0]} = ${mm(a.total)}` }]
          : [{ label: 'Area', value: `${mm(a.total)} ${sq}`, working: 'Added up strip by strip: S = 2π ∫ y √(1 + (dy/dx)²) dx' }],
    }
  }
  const maxR = Math.max(...profile.map((p) => p[1]))
  return { vertices, faces, axes: [{ at: [0, 0, 0], dir: [1, 0, 0], r: maxR }], info }
}

/** What each named surface does, for the class. */
const DESCRIBE: Record<string, string> = {
  'End face': 'The cut end. It shows the cross-section, whose area sets the mass and the stress.',
  'Flange outer face': 'The flanges are far from the centre, so they carry most of the bending stress.',
  'Flange inner face': 'Inside face of a flange, where it meets the web.',
  'Flange edge': 'The tip of a flange.',
  'Flange toe': 'The free edge of a flange.',
  'Web face': 'The web joins the flanges and carries most of the shear force.',
  'Web inner face': 'Inside of the web, between the flanges.',
  'Web outer face': 'The flat back of the channel, often bolted to a wall or column.',
  'Leg outer face': 'Outside of a leg. The two legs meet at the heel.',
  'Leg inner face': 'Inside of a leg. The two inner faces meet at the root.',
  'Leg toe': 'The free end of a leg.',
  'Stem face': 'Side of the stem (the web of the T).',
  'Stem toe': 'The bottom of the stem, furthest from the flange.',
  'Flange top face': 'Top of the flange.',
  'Flange underside': 'Underside of the flange, either side of the stem.',
  'Bore': 'The hole through the middle, for a shaft, a pin or a bolt.',
  'Outside surface': 'The turned outside of the part.',
  'Shoulder': 'Where the diameter steps down. A bearing or gear is pushed up against it.',
  'Large diameter': 'The bigger turned diameter.',
  'Small diameter': 'The smaller turned diameter, often where a bearing fits.',
  'Large end face': 'The flat end of the large diameter.',
  'Small end face': 'The flat end of the small diameter.',
  'Body': 'The sleeve that sits inside the housing.',
  'Body end face': 'The end of the sleeve.',
  'Flange face': 'This face of the flange sits against the housing.',
  'Flange rim': 'The outside of the flange.',
  'Front face': 'The front of the flange.',
  Flat: 'A spanner grips the nut on two opposite flats.',
  'Bearing face': 'The face that presses on the washer or the part being clamped.',
  'Bolt hole': 'The threaded hole. The bolt screws in here.',
  Teeth: 'Involute teeth. They roll against the teeth of the other gear, so the speed ratio stays constant.',
  'Gear face': 'The side of the gear.',
  'Curved surface': 'Made by spinning the curve a full turn round the x-axis.',
  'Sketch face': 'The outline you drew, pushed out to make the part. Its area × the thickness gives the volume.',
  'Top face': 'A flat face on top.',
  'Bottom face': 'A flat face underneath, often the one it sits on.',
  'Side face': 'A flat upright face.',
  'Sloping face': 'A face at an angle: a chamfer or a taper.',
  Hole: 'A hole through the part, for a bolt, pin or shaft.',
  'Flat face': 'A flat face square to the axis: an end or a shoulder.',
  'Cylindrical surface': 'A turned diameter, parallel to the axis.',
  'Conical surface': 'A taper or chamfer, turned at an angle to the axis.',
  'End disc': 'A flat circle at one end, radius f(x) there.',
}

/* ---------- Parts sketched on the board ---------- */

function sketchScale(src: SketchSource, W: number) {
  // W is the overall width, wheels and all.
  const all = [...src.outer, ...(src.parts ?? []).flat()]
  const xs = all.map((p) => p[0])
  const ys = all.map((p) => p[1])
  const x0 = Math.min(...xs)
  const y1 = Math.max(...ys)
  return { k: W / (Math.max(...xs) - x0 || 1), x0, y0: Math.min(...ys), y1 }
}

const ccw = (p: V2[]) => (area2(p) < 0 ? [...p].reverse() : p)

/** The sketch in millimetres, y up, from its bottom-left corner. */
function sketchFlat(src: SketchSource, d: PartDims) {
  const { k, x0, y1 } = sketchScale(src, d.W)
  const map = ([x, y]: V2): V2 => [(x - x0) * k, (y1 - y) * k]
  return {
    outline: ccw(src.outer.map(map)),
    holes: src.holes.map((h) => ccw(h.map(map))),
    extras: (src.parts ?? []).map((q) => ccw(q.map(map))),
    map,
  }
}

/** Keep the part of a polygon on the side y ≥ 0. */
function clipUpper(p: V2[]): V2[] {
  const out: V2[] = []
  for (let i = 0; i < p.length; i++) {
    const a = p[i]
    const b = p[(i + 1) % p.length]
    if (a[1] >= 0) out.push(a)
    if (a[1] >= 0 !== b[1] >= 0) {
      const t = a[1] / (a[1] - b[1])
      out.push([a[0] + (b[0] - a[0]) * t, 0])
    }
  }
  return out
}

/** The sketch as an (x, r) profile to spin, and how each board point maps onto it. */
function sketchProfile(src: SketchSource, d: PartDims): { profile: V2[]; map: (p: V2) => V2 } {
  const { k, x0, y1 } = sketchScale(src, d.W)
  const ax = src.axis
  // Along the axis, and the signed distance from it (one side positive).
  const map = ([x, y]: V2): V2 =>
    ax?.dir === 'v' ? [(y1 - y) * k, (x - ax.at) * k] : [(x - x0) * k, ((ax?.at ?? y1) - y) * k]
  let pts = src.outer.map(map)
  const size = d.W
  const hi = Math.max(...pts.map((p) => p[1]))
  const lo = Math.min(...pts.map((p) => p[1]))
  // Drawn on the other side of the line: mirror it over.
  let flip = 1
  if (hi <= size * 0.01 || (lo < -size * 0.01 && Math.abs(lo) > hi)) flip = -1
  pts = pts.map(([x, r]) => [x, r * flip] as V2)
  // The whole outline drawn across the centre line: keep the top half.
  if (Math.min(...pts.map((p) => p[1])) < -size * 0.01) pts = clipUpper(pts)
  pts = pts.map(([x, r]) => [x, r < size * 0.01 ? 0 : r] as V2)
  // Drop repeated points and points in the middle of a straight run along the axis.
  pts = pts.filter((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const o = pts[(i - 1 + pts.length) % pts.length]
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6) return false
    return !(p[1] === 0 && q[1] === 0 && o[1] === 0)
  })
  pts = ccw(pts)
  // Start on the axis edge, if there is one (the section drawing expects it).
  const at = pts.findIndex((p, i) => p[1] === 0 && pts[(i + 1) % pts.length][1] === 0)
  if (at > 0) pts = [...pts.slice(at), ...pts.slice(0, at)]
  return { profile: pts, map: (p) => (([x, r]) => [x, r * flip] as V2)(map(p)) }
}

function extrudeTags(outline: V2[]) {
  return outline.map((p, i) => {
    const q = outline[(i + 1) % outline.length]
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const nx = (q[1] - p[1]) / l
    const ny = -(q[0] - p[0]) / l
    return ny > 0.95 ? 'Top face' : ny < -0.95 ? 'Bottom face' : Math.abs(nx) > 0.95 ? 'Side face' : 'Sloping face'
  })
}

function revolveTags(profile: V2[]) {
  return profile.map((p, i) => {
    const q = profile[(i + 1) % profile.length]
    if (p[1] === 0 && q[1] === 0) return 'axis'
    if (Math.abs(q[0] - p[0]) < 1e-6) return 'Flat face'
    if (Math.abs(q[1] - p[1]) < 1e-6) return 'Cylindrical surface'
    return 'Conical surface'
  })
}

/** Area, centroid and second moments of any outline with holes (Green's theorem). */
export function polygonProps(outline: V2[], holes: V2[][] = [], extras: V2[][] = []) {
  const one = (p: V2[], sign: number) => {
    let A = 0
    let Sx = 0
    let Sy = 0
    let Ixx = 0
    let Iyy = 0
    for (let i = 0; i < p.length; i++) {
      const [x0, y0] = p[i]
      const [x1, y1] = p[(i + 1) % p.length]
      const c = x0 * y1 - x1 * y0
      A += c / 2
      Sx += ((x0 + x1) * c) / 6
      Sy += ((y0 + y1) * c) / 6
      Ixx += ((y0 * y0 + y0 * y1 + y1 * y1) * c) / 12
      Iyy += ((x0 * x0 + x0 * x1 + x1 * x1) * c) / 12
    }
    const s = sign * Math.sign(A || 1)
    return { A: A * s, Sx: Sx * s, Sy: Sy * s, Ixx: Ixx * s, Iyy: Iyy * s }
  }
  const parts = [one(outline, 1), ...extras.map((e) => one(e, 1)), ...holes.map((h) => one(h, -1))]
  const sum = (k: 'A' | 'Sx' | 'Sy' | 'Ixx' | 'Iyy') => parts.reduce((t, q) => t + q[k], 0)
  const A = sum('A')
  const cx = sum('Sx') / A
  const cy = sum('Sy') / A
  return { A, cx, cy, Ixx: sum('Ixx') - A * cy * cy, Iyy: sum('Iyy') - A * cx * cx }
}

/* ---------- The parts ---------- */

/** Outline of a steel section from its bottom-left corner, and the rectangles it is made of. */
interface Rect {
  name: string
  x: number
  y: number
  w: number
  h: number
}

function sectionShape(kind: PartKind, d: PartDims): { outline: V2[]; rects: Rect[]; tags: string[] } | null {
  switch (kind) {
    case 'ibeam': {
      const { D, B, T, t } = d
      const a = (B - t) / 2
      const b = (B + t) / 2
      return {
        outline: [[0, 0], [B, 0], [B, T], [b, T], [b, D - T], [B, D - T], [B, D], [0, D], [0, D - T], [a, D - T], [a, T], [0, T]],
        rects: [
          { name: 'Bottom flange', x: 0, y: 0, w: B, h: T },
          { name: 'Web', x: a, y: T, w: t, h: D - 2 * T },
          { name: 'Top flange', x: 0, y: D - T, w: B, h: T },
        ],
        tags: ['Flange outer face', 'Flange edge', 'Flange inner face', 'Web face', 'Flange inner face', 'Flange edge', 'Flange outer face', 'Flange edge', 'Flange inner face', 'Web face', 'Flange inner face', 'Flange edge'],
      }
    }
    case 'channel': {
      const { D, B, T, t } = d
      return {
        outline: [[0, 0], [B, 0], [B, T], [t, T], [t, D - T], [B, D - T], [B, D], [0, D]],
        rects: [
          { name: 'Web', x: 0, y: 0, w: t, h: D },
          { name: 'Bottom flange', x: t, y: 0, w: B - t, h: T },
          { name: 'Top flange', x: t, y: D - T, w: B - t, h: T },
        ],
        tags: ['Flange outer face', 'Flange toe', 'Flange inner face', 'Web inner face', 'Flange inner face', 'Flange toe', 'Flange outer face', 'Web outer face'],
      }
    }
    case 'angle': {
      const { A, B, t } = d
      return {
        outline: [[0, 0], [B, 0], [B, t], [t, t], [t, A], [0, A]],
        rects: [
          { name: 'Flat leg', x: 0, y: 0, w: B, h: t },
          { name: 'Upright leg', x: 0, y: t, w: t, h: A - t },
        ],
        tags: ['Leg outer face', 'Leg toe', 'Leg inner face', 'Leg inner face', 'Leg toe', 'Leg outer face'],
      }
    }
    case 'tee': {
      const { B, D, T, t } = d
      const a = (B - t) / 2
      const b = (B + t) / 2
      return {
        outline: [[a, 0], [b, 0], [b, D - T], [B, D - T], [B, D], [0, D], [0, D - T], [a, D - T]],
        rects: [
          { name: 'Stem', x: a, y: 0, w: t, h: D - T },
          { name: 'Flange', x: 0, y: D - T, w: B, h: T },
        ],
        tags: ['Stem toe', 'Stem face', 'Flange underside', 'Flange edge', 'Flange top face', 'Flange edge', 'Flange underside', 'Stem face'],
      }
    }
    default:
      return null
  }
}

/** The (x, r) profile a turned part is spun from, with a name for each edge. */
function turnedProfile(kind: PartKind, d: PartDims, rev?: RevolveSource | null): { profile: V2[]; tags: string[] } | null {
  switch (kind) {
    case 'tube':
      return {
        profile: [[0, d.d / 2], [d.L, d.d / 2], [d.L, d.D / 2], [0, d.D / 2]],
        tags: ['Bore', 'End face', 'Outside surface', 'End face'],
      }
    case 'shaft': {
      const Lt = d.L1 + d.L2
      return {
        profile: [[0, 0], [Lt, 0], [Lt, d.d / 2], [d.L1, d.d / 2], [d.L1, d.D / 2], [0, d.D / 2]],
        tags: ['axis', 'Small end face', 'Small diameter', 'Shoulder', 'Large diameter', 'Large end face'],
      }
    }
    case 'bush': {
      const Lt = d.Ft + d.Lb
      return {
        profile: [[0, d.d / 2], [Lt, d.d / 2], [Lt, d.D / 2], [d.Ft, d.D / 2], [d.Ft, d.F / 2], [0, d.F / 2]],
        tags: ['Bore', 'Body end face', 'Body', 'Flange face', 'Flange rim', 'Front face'],
      }
    }
    case 'revolve': {
      if (!rev) return null
      const n = 48
      const curve: V2[] = []
      for (let i = n; i >= 0; i--) {
        const x = rev.a + ((rev.b - rev.a) * i) / n
        const y = Math.abs(rev.fn(x))
        curve.push([x, Number.isFinite(y) ? Math.min(y, 1e4) : 0])
      }
      // Along the axis, up the right end, back along the curve, down the left end.
      const profile: V2[] = [[rev.a, 0], [rev.b, 0], ...curve]
      const tags = ['axis', 'End disc', ...curve.map((_, i) => (i === curve.length - 1 ? 'End disc' : 'Curved surface'))]
      return { profile, tags }
    }
    default:
      return null
  }
}

function hexagon(s: number): V2[] {
  const R = s / Math.sqrt(3)
  return Array.from({ length: 6 }, (_, i) => [R * Math.cos((i * Math.PI) / 3), R * Math.sin((i * Math.PI) / 3)] as V2)
}

/** A spur gear's outline: involute teeth, 20° pressure angle. */
export function gearOutline(m: number, N: number): V2[] {
  const alpha = (20 * Math.PI) / 180
  const r = (m * N) / 2
  const ra = r + m
  const rf = r - 1.25 * m
  const rb = r * Math.cos(alpha)
  const inv = (a: number) => Math.tan(a) - a
  /** Half the tooth's angular width at radius rho. */
  const half = (rho: number) => Math.PI / (2 * N) + inv(alpha) - inv(Math.acos(Math.min(1, rb / rho)))
  const from = Math.max(rb, rf)
  const polar = (rho: number, th: number): V2 => [rho * Math.cos(th), rho * Math.sin(th)]
  const pts: V2[] = []
  const steps = 5
  for (let i = 0; i < N; i++) {
    const c = (i / N) * Math.PI * 2
    if (rf < rb) pts.push(polar(rf, c - half(rb)))
    for (let s = 0; s <= steps; s++) {
      const rho = from + ((ra - from) * s) / steps
      pts.push(polar(rho, c - half(rho)))
    }
    for (let s = steps; s >= 0; s--) {
      const rho = from + ((ra - from) * s) / steps
      pts.push(polar(rho, c + half(rho)))
    }
    if (rf < rb) pts.push(polar(rf, c + half(rb)))
    // Root circle between this tooth and the next.
    const a0 = c + half(from)
    const a1 = c + (Math.PI * 2) / N - half(from)
    for (const t of [1 / 3, 2 / 3]) pts.push(polar(rf, a0 + (a1 - a0) * t))
  }
  return pts
}

/** Two meshes as one (pieces of the same part). */
function joinMeshes(a: Mesh, b: Mesh): Mesh {
  const off = a.vertices.length
  return {
    vertices: [...a.vertices, ...b.vertices],
    faces: [
      ...a.faces,
      ...b.faces.map((f) => ({ ...f, loop: f.loop.map((v) => v + off), holes: f.holes?.map((h) => h.map((v) => v + off)) })),
    ],
    axes: [...a.axes, ...b.axes],
    info: { ...a.info, ...b.info },
  }
}

export function buildPart(kind: PartKind, d: PartDims, rev?: RevolveSource | null, sk?: SketchPart | null): Mesh | null {
  if (kind === 'sketch') {
    if (!sk) return null
    if (sk.op === 'revolve') {
      const { profile } = sketchProfile(sk.source, d)
      return profile.length >= 3 ? revolve(profile, revolveTags(profile)) : null
    }
    const { outline, holes, extras } = sketchFlat(sk.source, d)
    const allRound = holes.length > 0 && sk.source.holeRound.every(Boolean)
    // Every piece shares one centre: the middle of the whole drawing.
    const b = [...outline, ...extras.flat()].reduce((acc, p) => ({ x0: Math.min(acc.x0, p[0]), x1: Math.max(acc.x1, p[0]), y0: Math.min(acc.y0, p[1]), y1: Math.max(acc.y1, p[1]) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity })
    const centre: V2 = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]
    const r0 = allRound ? Math.max(...holes[0].map((p) => Math.hypot(p[0] - holes[0].reduce((s, q) => s + q[0], 0) / holes[0].length, p[1] - holes[0].reduce((s, q) => s + q[1], 0) / holes[0].length))) : 0
    let mesh = extrude(outline, holes, d.L, { cap: 'Sketch face', edges: extrudeTags(outline), hole: 'Hole', holeD: holes.length === 1 && allRound ? 2 * r0 : undefined }, 'mm', centre)
    // Separate pieces (wheels), each with its own named faces.
    extras.forEach((piece, i) => {
      const name = `Piece ${i + 2}`
      mesh = joinMeshes(mesh, extrude(piece, [], d.L, { cap: `${name} face`, edges: piece.map(() => `${name} edge`) }, 'mm', centre))
    })
    // Centre lines through round holes.
    mesh.axes = holes
      .filter((_, i) => sk.source.holeRound[i])
      .map((h) => {
        const c: V2 = [h.reduce((s, p) => s + p[0], 0) / h.length, h.reduce((s, p) => s + p[1], 0) / h.length]
        const r = Math.max(...h.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])))
        return { at: [c[0] - centre[0], c[1] - centre[1], 0] as V3, dir: [0, 0, 1] as V3, r }
      })
    return mesh
  }
  const sec = sectionShape(kind, d)
  if (sec) return extrude(sec.outline, [], d.L, { cap: 'End face', edges: sec.tags })
  const turned = turnedProfile(kind, d, rev)
  if (turned) return kind === 'revolve' ? revolve(turned.profile, turned.tags, 'units', 36) : revolve(turned.profile, turned.tags)
  if (kind === 'nut') {
    const mesh = extrude(hexagon(d.s), [circle(d.d / 2)], d.m, { cap: 'Bearing face', edges: Array(6).fill('Flat'), hole: 'Bolt hole', holeD: d.d })
    mesh.axes = [{ at: [0, 0, 0], dir: [0, 0, 1], r: d.s / Math.sqrt(3) }]
    return mesh
  }
  if (kind === 'gear') {
    const outline = gearOutline(d.m, d.N)
    const mesh = extrude(outline, [circle(d.d / 2)], d.b, { cap: 'Gear face', edges: outline.map(() => 'Teeth'), hole: 'Bore', holeD: d.d })
    mesh.axes = [{ at: [0, 0, 0], dir: [0, 0, 1], r: (d.m * (d.N + 2)) / 2 }]
    return mesh
  }
  return null
}

/* ---------- Sections, for the sectional view ---------- */

export interface DimLine {
  a: V2
  b: V2
  /** How far out the dimension line sits, in screen pixels; the sign picks the side. */
  off: number
  /** Extra distance out, in the drawing's own units (to clear the part). */
  offMm?: number
  text: string
}

export interface Section {
  title: string
  /** Loops of the cut face, filled with hatching (even-odd, so holes stay empty). */
  loops: V2[][]
  centroid?: V2
  /** Axes through the centroid (dash-dot): the neutral axes of a beam. */
  neutral?: { x: number; y: number }
  centreLines: [V2, V2][]
  circles: { c: V2; r: number; label?: string }[]
  dims: DimLine[]
  /** The strokes as drawn on the board, shown faintly behind the neat outline. */
  ghost?: V2[][]
  /** Small size labels along the edges. */
  labels?: { at: V2; text: string }[]
}

function sketchSection(sk: SketchPart, d: PartDims): Section {
  const src = sk.source
  if (sk.op === 'extrude') {
    const { outline, holes, extras, map } = sketchFlat(src, d)
    const p = polygonProps(outline, holes, extras)
    const xs = [...outline, ...extras.flat()].map((q) => q[0])
    const ys = [...outline, ...extras.flat()].map((q) => q[1])
    const W = Math.max(...xs)
    const H = Math.max(...ys)
    const labels = outline
      .map((q, i) => {
        const r = outline[(i + 1) % outline.length]
        const len = Math.hypot(r[0] - q[0], r[1] - q[1])
        const nx = (r[1] - q[1]) / (len || 1)
        const ny = -(r[0] - q[0]) / (len || 1)
        const out = Math.max(W, H) * 0.035
        return { at: [(q[0] + r[0]) / 2 + nx * out, (q[1] + r[1]) / 2 + ny * out] as V2, text: nice(len, 1), len }
      })
      .filter((l) => l.len > Math.max(W, H) * 0.06)
    return {
      title: `${sk.name || 'Sketched part'}: the outline, neatened`,
      loops: [outline, ...extras, ...holes],
      centroid: [p.cx, p.cy],
      neutral: { x: p.cx, y: p.cy },
      centreLines: [],
      circles: [],
      dims: [
        { a: [0, H], b: [W, H], off: -40, text: `W = ${nice(W, 1)}` },
        { a: [0, 0], b: [0, H], off: -48, text: nice(H, 1) },
      ],
      ghost: src.raw.map((s) => s.map(map)),
      labels: labels.map(({ at, text }) => ({ at, text })),
    }
  }
  const { profile, map } = sketchProfile(src, d)
  const touches = profile[0][1] === 0 && profile[1]?.[1] === 0
  const loops = touches ? [[...profile.slice(1), profile[0], ...mirror([...profile.slice(1), profile[0]]).slice(1, -1)]] : [profile, mirror(profile)]
  const xs = profile.map((q) => q[0])
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  const R = Math.max(...profile.map((q) => q[1]))
  const span = x1 - x0
  return {
    title: `${sk.name || 'Sketched part'}: section through the axis`,
    loops,
    centreLines: [[[x0 - span * 0.08, 0], [x1 + span * 0.08, 0]]],
    circles: [],
    dims: [
      { a: [x0, R], b: [x1, R], off: -34, text: nice(span, 1) },
      { a: [x1, -R], b: [x1, R], off: 44, text: `Ø${nice(2 * R, 1)}` },
    ],
    ghost: src.raw.map((s) => s.map(map)),
  }
}

const mirror = (p: V2[]): V2[] => p.map(([x, y]) => [x, -y] as V2).reverse()

export function sectionOf(kind: PartKind, d: PartDims, rev?: RevolveSource | null, sk?: SketchPart | null): Section | null {
  if (kind === 'sketch' && sk) return sketchSection(sk, d)
  const sec = sectionShape(kind, d)
  if (sec) {
    const p = sectionProps(sec.rects)
    const xs = sec.outline.map((q) => q[0])
    const W = Math.max(...xs)
    const H = Math.max(...sec.outline.map((q) => q[1]))
    const dims: DimLine[] = [
      { a: [0, H], b: [W, H], off: -34, text: kind === 'angle' ? `B = ${mm(d.B)}` : `B = ${mm(d.B)}` },
      { a: [0, 0], b: [0, H], off: -46, text: kind === 'angle' ? `A = ${mm(d.A)}` : `D = ${mm(d.D)}` },
    ]
    if (kind === 'ibeam' || kind === 'tee') dims.push({ a: [W, H - d.T], b: [W, H], off: 34, text: `T = ${mm(d.T)}` })
    if (kind === 'channel') dims.push({ a: [W, H - d.T], b: [W, H], off: 34, text: `T = ${mm(d.T)}` })
    if (kind === 'ibeam' || kind === 'tee') {
      const y = kind === 'ibeam' ? H * 0.3 : (H - d.T) * 0.3
      dims.push({ a: [(W - d.t) / 2, y], b: [(W + d.t) / 2, y], off: 0, text: `t = ${mm(d.t)}` })
    }
    if (kind === 'channel') dims.push({ a: [0, H / 2], b: [d.t, H / 2], off: 0, text: `t = ${mm(d.t)}` })
    if (kind === 'angle') dims.push({ a: [W, 0], b: [W, d.t], off: 34, text: `t = ${mm(d.t)}` })
    return {
      title: 'Cross-section, cut square across the length',
      loops: [sec.outline],
      centroid: [p.cx, p.cy],
      neutral: { x: p.cx, y: p.cy },
      centreLines: [],
      circles: [],
      dims,
    }
  }
  const turned = turnedProfile(kind, d, rev)
  if (turned) {
    // Cut along the axis: the profile and its mirror image.
    const prof = turned.profile.filter((_, i, all) => !(i === 0 && all[0][1] < 1e-9 && all[1][1] < 1e-9))
    const touches = turned.profile[0][1] < 1e-9 && turned.profile[1][1] < 1e-9
    let loops: V2[][]
    if (touches) {
      // One piece: the top outline from right to left, then its mirror back.
      const top = turned.profile.slice(1).concat([turned.profile[0]])
      loops = [[...top, ...mirror(top).slice(1, -1)]]
    } else loops = [prof, mirror(prof)]
    const xs = turned.profile.map((q) => q[0])
    const x0 = Math.min(...xs)
    const x1 = Math.max(...xs)
    const dims: DimLine[] = []
    const dia = (x: number, r: number, off: number, name: string) => dims.push({ a: [x, -r], b: [x, r], off, text: `${name}${mm(2 * r)}` })
    if (kind === 'tube') {
      dia(x1, d.D / 2, 40, 'Ø')
      dia(x0, d.d / 2, -40, 'Ø')
      dims.push({ a: [x0, d.D / 2], b: [x1, d.D / 2], off: -30, text: `L = ${mm(d.L)}` })
    } else if (kind === 'shaft') {
      dia(x0, d.D / 2, -40, 'Ø')
      dia(x1, d.d / 2, 40, 'Ø')
      dims.push({ a: [x0, d.D / 2], b: [x0 + d.L1, d.D / 2], off: -30, text: `L₁ = ${mm(d.L1)}` })
      dims.push({ a: [x0 + d.L1, d.D / 2], b: [x1, d.D / 2], off: -30, text: `L₂ = ${mm(d.L2)}` })
    } else if (kind === 'bush') {
      dia(x0, d.F / 2, -40, 'Ø')
      dia(x1, d.D / 2, 40, 'Ø')
      dims.push({ a: [x0, d.F / 2], b: [x0 + d.Ft, d.F / 2], off: -30, text: mm(d.Ft) })
      dims.push({ a: [x0 + d.Ft, d.F / 2], b: [x1, d.F / 2], off: -30, text: mm(d.Lb) })
      dims.push({ a: [x0 + d.Ft + d.Lb / 2, -d.d / 2], b: [x0 + d.Ft + d.Lb / 2, d.d / 2], off: 0, text: `Ø${mm(d.d)} bore` })
    } else if (rev) {
      dims.push({ a: [x0, 0], b: [x1, 0], off: 0, text: `from x = ${nice(rev.a)} to ${nice(rev.b)}` })
    }
    const span = x1 - x0
    return {
      title: kind === 'revolve' ? 'Section through the axis of spin' : 'Section through the axis (A–A)',
      loops,
      centreLines: [[[x0 - span * 0.08, 0], [x1 + span * 0.08, 0]]],
      circles: [],
      dims,
    }
  }
  if (kind === 'nut' || kind === 'gear') {
    const outer = kind === 'nut' ? hexagon(d.s) : gearOutline(d.m, d.N)
    const hole = circle(d.d / 2)
    const R = kind === 'nut' ? d.s / Math.sqrt(3) : (d.m * (d.N + 2)) / 2
    const dims: DimLine[] =
      kind === 'nut'
        ? [
            { a: [R / 2, -d.s / 2], b: [R / 2, d.s / 2], off: 40, offMm: R / 2, text: `s = ${mm(d.s)}` },
            { a: [-R, 0], b: [R, 0], off: 34, offMm: d.s / 2, text: `e = ${mm(2 * R)}` },
            { a: [-d.d / 2, 0], b: [d.d / 2, 0], off: 0, text: `Ø${mm(d.d)}` },
          ]
        : [
            { a: [-R, 0], b: [R, 0], off: 34, offMm: R, text: `tip Ø${mm(2 * R)}` },
            { a: [-d.d / 2, 0], b: [d.d / 2, 0], off: 0, text: `bore Ø${mm(d.d)}` },
          ]
    return {
      title: kind === 'nut' ? 'Face of the nut' : 'Face of the gear',
      loops: [outer, hole],
      centreLines: [
        [[-R * 1.15, 0], [R * 1.15, 0]],
        [[0, -R * 1.15], [0, R * 1.15]],
      ],
      circles: kind === 'gear' ? [{ c: [0, 0], r: (d.m * d.N) / 2, label: `pitch circle Ø${mm(d.m * d.N)}` }] : [],
      dims,
    }
  }
  return null
}

/* ---------- Properties, with the working ---------- */

function sectionProps(rects: Rect[]) {
  const A = rects.reduce((s, r) => s + r.w * r.h, 0)
  const cx = rects.reduce((s, r) => s + r.w * r.h * (r.x + r.w / 2), 0) / A
  const cy = rects.reduce((s, r) => s + r.w * r.h * (r.y + r.h / 2), 0) / A
  const Ixx = rects.reduce((s, r) => s + (r.w * r.h ** 3) / 12 + r.w * r.h * (r.y + r.h / 2 - cy) ** 2, 0)
  const Iyy = rects.reduce((s, r) => s + (r.h * r.w ** 3) / 12 + r.w * r.h * (r.x + r.w / 2 - cx) ** 2, 0)
  return { A, cx, cy, Ixx, Iyy }
}

export interface PropGroup {
  title: string
  lines: Line[]
}

const PI = 'π'

export function propertiesOf(kind: PartKind, d: PartDims, mat: Material, rev?: RevolveSource | null, sk?: SketchPart | null): PropGroup[] {
  const kg = (mm3: number) => mm3 * 1e-9 * mat.density
  const massLine = (V: number): Line => ({
    label: `Mass in ${mat.name.toLowerCase()} = ρV`,
    value: `${nice(kg(V), 3)} kg`,
    working: `${nice(mat.density)} kg/m³ × ${nice(V)} mm³ × 10⁻⁹ = ${nice(kg(V), 3)} kg`,
  })
  const sec = sectionShape(kind, d)
  if (sec) {
    const p = sectionProps(sec.rects)
    const H = Math.max(...sec.outline.map((q) => q[1]))
    const W = Math.max(...sec.outline.map((q) => q[0]))
    const ymax = Math.max(p.cy, H - p.cy)
    const xmax = Math.max(p.cx, W - p.cx)
    const r1 = (n: number) => Math.round(n * 10) / 10
    return [
      {
        title: 'Section properties',
        lines: [
          {
            label: 'Area A = Σ b × h',
            value: `${nice(p.A)} mm²`,
            working: `${sec.rects.map((r) => `${r1(r.w)}×${r1(r.h)}`).join(' + ')} = ${nice(p.A)}`,
          },
          {
            label: 'Centroid from the bottom, ȳ = Σ(A·y) ÷ ΣA',
            value: `${nice(p.cy)} mm`,
            working: `(${sec.rects.map((r) => `${nice(r.w * r.h)}×${r1(r.y + r.h / 2)}`).join(' + ')}) ÷ ${nice(p.A)} = ${nice(p.cy)}`,
          },
          {
            label: 'Centroid from the left, x̄ = Σ(A·x) ÷ ΣA',
            value: `${nice(p.cx)} mm`,
            working: `(${sec.rects.map((r) => `${nice(r.w * r.h)}×${r1(r.x + r.w / 2)}`).join(' + ')}) ÷ ${nice(p.A)} = ${nice(p.cx)}`,
          },
          {
            label: 'Second moment of area, Iₓₓ = Σ(bh³/12 + A·d²)',
            value: `${nice(p.Ixx)} mm⁴`,
            working: sec.rects
              .map((r) => `${r.name}: ${r1(r.w)}×${r1(r.h)}³/12 + ${nice(r.w * r.h)}×${r1(r.y + r.h / 2 - p.cy)}²`)
              .join(' · '),
          },
          {
            label: 'Iᵧᵧ = Σ(hb³/12 + A·d²)',
            value: `${nice(p.Iyy)} mm⁴`,
            working: sec.rects
              .map((r) => `${r.name}: ${r1(r.h)}×${r1(r.w)}³/12 + ${nice(r.w * r.h)}×${r1(r.x + r.w / 2 - p.cx)}²`)
              .join(' · '),
          },
          {
            label: 'Section modulus Zₓₓ = I ÷ y_max',
            value: `${nice(p.Ixx / ymax)} mm³`,
            working: `${nice(p.Ixx)} ÷ ${nice(ymax)} = ${nice(p.Ixx / ymax)}. Bending stress σ = M ÷ Z`,
          },
          { label: 'Zᵧᵧ = I ÷ x_max', value: `${nice(p.Iyy / xmax)} mm³`, working: `${nice(p.Iyy)} ÷ ${nice(xmax)}` },
          {
            label: 'Radius of gyration k = √(I ÷ A)',
            value: `kₓₓ ${nice(Math.sqrt(p.Ixx / p.A))} mm · kᵧᵧ ${nice(Math.sqrt(p.Iyy / p.A))} mm`,
            working: 'The smaller one decides how easily it buckles as a strut',
          },
        ],
      },
      {
        title: 'Where bh³/12 comes from',
        lines: [
          {
            label: 'I = ∫ y² dA',
            value: 'Each thin strip of area dA, y from the axis, adds y² dA',
            working: `For a rectangle b × h about its centre: ∫ y² b dy from −h/2 to h/2 = b[y³/3] = bh³/12. A part whose own centroid is d away adds A·d² (the parallel axis theorem).`,
          },
        ],
      },
      {
        title: 'Weight',
        lines: [
          {
            label: 'Mass per metre = A × ρ',
            value: `${nice(p.A * 1e-6 * mat.density)} kg/m`,
            working: `${nice(p.A)} mm² × 10⁻⁶ × ${nice(mat.density)} kg/m³`,
          },
          { label: 'Volume = A × L', value: `${nice(p.A * d.L)} mm³`, working: `${nice(p.A)} × ${nice(d.L)}` },
          massLine(p.A * d.L),
        ],
      },
    ]
  }

  if (kind === 'sketch' && sk) {
    if (sk.op === 'extrude') {
      const { outline, holes, extras } = sketchFlat(sk.source, d)
      const p = polygonProps(outline, holes, extras)
      const everything = [...outline, ...extras.flat()]
      const H = Math.max(...everything.map((q) => q[1]))
      const W = Math.max(...everything.map((q) => q[0]))
      return [
        {
          title: 'Section properties',
          lines: [
            { label: 'Area A', value: `${nice(p.A)} mm²`, working: `Worked out round the outline you drew (the shoelace formula: A = ½ Σ (xᵢyᵢ₊₁ − xᵢ₊₁yᵢ))${extras.length ? `, plus ${extras.length} separate piece${extras.length > 1 ? 's' : ''}` : ''}${holes.length ? `, less ${holes.length} hole${holes.length > 1 ? 's' : ''}` : ''}` },
            { label: 'Centroid G (x̄, ȳ)', value: `(${nice(p.cx)}, ${nice(p.cy)}) mm`, working: 'From the bottom-left corner. x̄ = ∫x dA ÷ A, ȳ = ∫y dA ÷ A' },
            { label: 'Iₓₓ = ∫ y² dA about G', value: `${nice(p.Ixx)} mm⁴`, working: "Green's theorem turns the area integral into a sum round the edges" },
            { label: 'Iᵧᵧ = ∫ x² dA about G', value: `${nice(p.Iyy)} mm⁴` },
            { label: 'Zₓₓ = I ÷ y_max', value: `${nice(p.Ixx / Math.max(p.cy, H - p.cy))} mm³`, working: `Bending stress σ = M ÷ Z` },
            { label: 'Zᵧᵧ = I ÷ x_max', value: `${nice(p.Iyy / Math.max(p.cx, W - p.cx))} mm³` },
          ],
        },
        {
          title: 'Volume and mass',
          lines: [{ label: 'V = A × thickness', value: `${nice(p.A * d.L)} mm³`, working: `${nice(p.A)} × ${nice(d.L)}` }, massLine(p.A * d.L)],
        },
      ]
    }
    const { profile } = sketchProfile(sk.source, d)
    const p = polygonProps(profile)
    const V = 2 * Math.PI * p.cy * p.A
    let S = 0
    profile.forEach((q, i) => {
      const r = profile[(i + 1) % profile.length]
      if (q[1] === 0 && r[1] === 0) return
      S += 2 * Math.PI * ((q[1] + r[1]) / 2) * Math.hypot(r[0] - q[0], r[1] - q[1])
    })
    return [
      {
        title: "Volume by Pappus' theorem",
        lines: [
          { label: 'Area of the half-section A', value: `${nice(p.A)} mm²`, working: 'The outline you drew, on one side of the centre line' },
          { label: 'Distance of its centroid from the axis r̄', value: `${nice(p.cy)} mm` },
          {
            label: 'V = 2π r̄ A',
            value: `${nice(V)} mm³`,
            working: `2π × ${nice(p.cy)} × ${nice(p.A)} = ${nice(V)}. The centroid travels 2πr̄ in one turn, sweeping out the volume.`,
          },
          { label: 'The same as the integral', value: 'V = ∫ π(R² − r²) dx', working: 'The washer method, slice by slice along the axis' },
          massLine(V),
        ],
      },
      {
        title: 'Surface',
        lines: [{ label: 'S = Σ 2π r̄ × edge length', value: `${nice(S)} mm²`, working: "Pappus' theorem for each edge you drew, spun round the axis" }],
      },
    ]
  }

  switch (kind) {
    case 'tube': {
      const A = (Math.PI * (d.D ** 2 - d.d ** 2)) / 4
      const I = (Math.PI * (d.D ** 4 - d.d ** 4)) / 64
      return [
        {
          title: 'Cross-section (a ring)',
          lines: [
            { label: `A = ${PI}(D² − d²)/4`, value: `${nice(A)} mm²`, working: `${PI}(${d.D}² − ${d.d}²)/4 = ${nice(A)}` },
            { label: `I = ${PI}(D⁴ − d⁴)/64`, value: `${nice(I)} mm⁴`, working: `${PI}(${d.D}⁴ − ${d.d}⁴)/64` },
            { label: `Polar J = ${PI}(D⁴ − d⁴)/32`, value: `${nice(2 * I)} mm⁴`, working: 'Resists twisting: shear stress τ = T·r ÷ J' },
            { label: 'Wall thickness', value: `${nice((d.D - d.d) / 2)} mm`, working: `(D − d) ÷ 2` },
          ],
        },
        {
          title: 'Volume, by the washer method',
          lines: [
            {
              label: `V = ∫₀ᴸ ${PI}(R² − r²) dx = ${PI}(R² − r²)L`,
              value: `${nice(A * d.L)} mm³`,
              working: `${PI}(${nice(d.D / 2)}² − ${nice(d.d / 2)}²) × ${d.L} = ${nice(A * d.L)}`,
            },
            massLine(A * d.L),
          ],
        },
      ]
    }
    case 'shaft': {
      const v1 = (Math.PI * d.D ** 2 * d.L1) / 4
      const v2 = (Math.PI * d.d ** 2 * d.L2) / 4
      return [
        {
          title: 'Volume, by the disc method',
          lines: [
            {
              label: `V = ∫ ${PI}r² dx, one cylinder per step`,
              value: `${nice(v1 + v2)} mm³`,
              working: `${PI}×${nice(d.D / 2)}²×${d.L1} + ${PI}×${nice(d.d / 2)}²×${d.L2} = ${nice(v1)} + ${nice(v2)}`,
            },
            massLine(v1 + v2),
          ],
        },
        {
          title: 'Twisting (torsion)',
          lines: [
            { label: `J = ${PI}d⁴/32 on the small diameter`, value: `${nice((Math.PI * d.d ** 4) / 32)} mm⁴`, working: `${PI} × ${d.d}⁴ ÷ 32` },
            { label: 'Shear stress for 100 N·m', value: `${nice((100e3 * (d.d / 2)) / ((Math.PI * d.d ** 4) / 32))} N/mm²`, working: `τ = T·r ÷ J = 100 000 × ${nice(d.d / 2)} ÷ J. The small end is the weak point.` },
            { label: 'Step at the shoulder', value: `${nice((d.D - d.d) / 2)} mm`, working: '(D − d) ÷ 2. A sharp step raises the stress; a fillet radius lowers it.' },
          ],
        },
      ]
    }
    case 'bush': {
      const v1 = (Math.PI * (d.F ** 2 - d.d ** 2) * d.Ft) / 4
      const v2 = (Math.PI * (d.D ** 2 - d.d ** 2) * d.Lb) / 4
      return [
        {
          title: 'Volume, by the washer method',
          lines: [
            {
              label: `V = ${PI}(F² − d²)/4 × flange + ${PI}(D² − d²)/4 × body`,
              value: `${nice(v1 + v2)} mm³`,
              working: `${nice(v1)} + ${nice(v2)} = ${nice(v1 + v2)}`,
            },
            massLine(v1 + v2),
          ],
        },
        {
          title: 'Bearing',
          lines: [
            { label: 'Bearing area = d × length', value: `${nice(d.d * (d.Ft + d.Lb))} mm²`, working: `${d.d} × ${d.Ft + d.Lb}. Pressure = load ÷ this area` },
            { label: 'Wall thickness of the body', value: `${nice((d.D - d.d) / 2)} mm` },
          ],
        },
      ]
    }
    case 'nut': {
      const hex = (Math.sqrt(3) / 2) * d.s ** 2
      const hole = (Math.PI * d.d ** 2) / 4
      const e = (2 * d.s) / Math.sqrt(3)
      return [
        {
          title: 'Sizes',
          lines: [
            { label: 'Across corners e = 2s ÷ √3', value: `${nice(e)} mm`, working: `2 × ${d.s} ÷ √3. Every side of the hexagon is s ÷ √3 = ${nice(e / 2)}` },
            { label: 'Spanner size', value: `${nice(d.s)} mm`, working: 'Spanners are sized across the flats' },
          ],
        },
        {
          title: 'Volume',
          lines: [
            { label: 'Hexagon area = (√3/2)s²', value: `${nice(hex)} mm²`, working: `(√3/2) × ${d.s}² = ${nice(hex)}` },
            { label: `Hole area = ${PI}d²/4`, value: `${nice(hole)} mm²`, working: `${PI} × ${d.d}² ÷ 4` },
            { label: 'V = (hexagon − hole) × m', value: `${nice((hex - hole) * d.m)} mm³`, working: `(${nice(hex)} − ${nice(hole)}) × ${d.m}` },
            massLine((hex - hole) * d.m),
          ],
        },
      ]
    }
    case 'gear': {
      const { m, N } = d
      const outline = gearOutline(m, N)
      const area = Math.abs(area2(outline)) - (Math.PI * d.d ** 2) / 4
      return [
        {
          title: 'Gear sizes (all from m and N)',
          lines: [
            { label: 'Pitch diameter d = mN', value: `${nice(m * N)} mm`, working: `${m} × ${N}. Two gears mesh where their pitch circles touch` },
            { label: 'Tip diameter = m(N + 2)', value: `${nice(m * (N + 2))} mm`, working: `${m} × ${N + 2}` },
            { label: 'Root diameter = m(N − 2.5)', value: `${nice(m * (N - 2.5))} mm`, working: `${m} × ${N - 2.5}` },
            { label: 'Addendum = m · dedendum = 1.25m', value: `${nice(m)} mm · ${nice(1.25 * m)} mm` },
            { label: `Circular pitch p = ${PI}m`, value: `${nice(Math.PI * m)} mm`, working: 'Tooth to tooth, measured round the pitch circle' },
            { label: 'Tooth thickness = p ÷ 2', value: `${nice((Math.PI * m) / 2)} mm` },
            { label: 'Base circle = d cos 20°', value: `${nice(m * N * Math.cos((20 * Math.PI) / 180))} mm`, working: 'The involute flanks unwind from this circle' },
            { label: 'Speed ratio with a gear of n teeth', value: `n ÷ ${N}`, working: `With a 40-tooth gear: 40 ÷ ${N} = ${nice(40 / N)}` },
          ],
        },
        {
          title: 'Volume',
          lines: [
            { label: 'V = face area × b', value: `${nice(area * d.b)} mm³`, working: `${nice(area)} mm² (worked out round the tooth outline) × ${d.b}` },
            massLine(area * d.b),
          ],
        },
      ]
    }
    case 'revolve': {
      if (!rev) return []
      const f2 = (x: number) => rev.fn(x) ** 2
      const n = 400
      const h = (rev.b - rev.a) / n
      let s = f2(rev.a) + f2(rev.b)
      for (let i = 1; i < n; i++) s += f2(rev.a + i * h) * (i % 2 ? 4 : 2)
      const integral = (s * h) / 3
      const dy = (x: number) => (rev.fn(x + 1e-5) - rev.fn(x - 1e-5)) / 2e-5
      const g = (x: number) => Math.abs(rev.fn(x)) * Math.sqrt(1 + dy(x) ** 2)
      let t = g(rev.a) + g(rev.b)
      for (let i = 1; i < n; i++) t += g(rev.a + i * h) * (i % 2 ? 4 : 2)
      const surface = 2 * Math.PI * ((t * h) / 3)
      const yLabel = rev.label.replace(/^y\s*=\s*/, '')
      return [
        {
          title: 'Volume of revolution',
          lines: [
            {
              label: `V = ${PI} ∫ y² dx from ${nice(rev.a)} to ${nice(rev.b)}`,
              value: `${nice(Math.PI * integral, 3)} units³`,
              working: `${PI} ∫ (${yLabel})² dx = ${PI} × ${nice(integral, 4)} = ${nice(Math.PI * integral, 3)}`,
            },
            {
              label: 'Why',
              value: 'A thin disc at x has radius y and thickness dx',
              working: `Its volume is ${PI}y² dx. Adding up every disc from a to b is the integral.`,
            },
            {
              label: 'Curved surface S = 2π ∫ y √(1 + (dy/dx)²) dx',
              value: `${nice(surface, 3)} units²`,
              working: "Worked out by Simpson's rule with 400 strips",
            },
          ],
        },
      ]
    }
    default:
      return []
  }
}

/** Every part's definition, including a curve from the graph if there is one. */
export const partDef = (kind: PartKind) => (kind === 'revolve' ? REVOLVE_DEF : kind === 'sketch' ? SKETCH_DEF : PARTS.find((p) => p.kind === kind)!)
