// What a tapped part of a 3D solid is, with the maths worked out the way a
// teacher would write it on the board. Pure functions; solid-tool.tsx does the
// tapping and drawing. π = 22/7, as in Nigerian textbooks.
import { centroid, cross, describeSection, dot, factsOf, len, normalOf, planeAxes, polygonsOf, sub } from './solids'
import type { Dims, Solid, SolidKind, V2, V3 } from './solids'

const PI = 22 / 7
const r2 = (n: number) => Math.round(n * 100) / 100
const n2 = (n: number) => String(r2(n))
const dg = (n: number) => `${Math.round(n * 10) / 10}°`
const toDeg = (rad: number) => (rad * 180) / Math.PI

/** What the teacher has tapped. Corners collect, up to three. */
export type Pick =
  | { type: 'face'; index: number }
  | { type: 'edge'; a: number; b: number }
  | { type: 'points'; ids: number[] }

export interface PartLine {
  label: string
  value: string
  working?: string
}

export interface PartInfo {
  /** The part's name, e.g. "Face ABFE" or "Edge AB". */
  title: string
  /** What kind of part it is, in a few words. */
  what: string
  lines: PartLine[]
  /** What to tap next, if anything. */
  hint?: string
}

/* ---------- Which parts can be tapped ---------- */

/** Edges you can tap. Curved solids only have their rims. */
export function edgesOf(solid: Solid): [number, number][] {
  const src =
    solid.kind === 'sphere' ? [] : solid.kind === 'cylinder' ? solid.faces.slice(0, 2) : solid.kind === 'cone' ? solid.faces.slice(0, 1) : solid.faces
  const seen = new Set<string>()
  const out: [number, number][] = []
  for (const f of src) {
    for (let i = 0; i < f.length; i++) {
      const a = f[i]
      const b = f[(i + 1) % f.length]
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push([a, b])
    }
  }
  return out
}

/** Corners you can tap: every corner of a flat-faced solid, the tip of a cone. */
export function pointsOf(solid: Solid): number[] {
  if (!solid.curved) return solid.vertices.map((_, i) => i)
  if (solid.kind === 'cone') return [solid.vertices.length - 1]
  return []
}

/** Curved solids are drawn as many small faces; this groups them into real parts. */
export function partOfFace(kind: SolidKind, index: number): string {
  if (kind === 'cylinder') return index === 0 ? 'bottom' : index === 1 ? 'top' : 'curved'
  if (kind === 'cone') return index === 0 ? 'base' : 'curved'
  if (kind === 'sphere') return 'curved'
  return String(index)
}

/** The whole rim a tapped piece of rim belongs to, as corner numbers. */
export function rimOf(solid: Solid, a: number): number[] | null {
  if (solid.kind === 'cylinder') return a < solid.faces[0].length ? solid.faces[0] : solid.faces[1]
  if (solid.kind === 'cone') return solid.faces[0]
  return null
}

/* ---------- Names ---------- */

export function pointName(solid: Solid, i: number) {
  if (solid.kind === 'cone') return 'Apex'
  return solid.letters[i] ?? `P${i + 1}`
}

const faceName = (solid: Solid, fi: number) => solid.faces[fi].map((i) => solid.letters[i]).join('')
const edgeName = (solid: Solid, a: number, b: number) => `${solid.letters[a]}${solid.letters[b]}`

function faceRole(solid: Solid, fi: number, n: V3) {
  switch (solid.kind) {
    case 'cube':
    case 'cuboid':
      return n[1] > 0.9 ? 'the top face' : n[1] < -0.9 ? 'the bottom face (the base)' : 'a side face'
    case 'pyramid':
      return fi === 0 ? 'the base' : 'a sloping side face'
    case 'prism':
      return fi < 2 ? 'a triangular end' : 'a rectangular side face'
    default:
      return 'a face'
  }
}

/* ---------- Geometry helpers ---------- */

const facesWith = (solid: Solid, ...ids: number[]) =>
  solid.faces.map((f, i) => (ids.every((v) => f.includes(v)) ? i : -1)).filter((i) => i >= 0)

function flatten(poly: V3[]): V2[] {
  const [u, v] = planeAxes(normalOf(poly))
  return poly.map((p) => [dot(p, u), dot(p, v)] as V2)
}

/** Angle in degrees at b, between b→a and b→c. */
function angle3(a: V3, b: V3, c: V3) {
  const p = sub(a, b)
  const q = sub(c, b)
  return toDeg(Math.acos(Math.max(-1, Math.min(1, dot(p, q) / ((len(p) || 1) * (len(q) || 1))))))
}

const sameSize = (a: number, b: number) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a))

/* ---------- The descriptions ---------- */

export function describePick(kind: SolidKind, d: Dims, solid: Solid, pick: Pick): PartInfo | null {
  if (pick.type === 'face') return solid.curved ? curvedFace(kind, d, pick.index) : flatFace(kind, d, solid, pick.index)
  if (pick.type === 'edge') return solid.curved ? rim(kind, d) : edge(kind, d, solid, pick.a, pick.b)
  if (pick.ids.length === 1) return kind === 'cone' ? apex(d) : corner(solid, pick.ids[0])
  if (pick.ids.length === 2) return twoPoints(solid, pick.ids[0], pick.ids[1])
  if (pick.ids.length === 3) return threePoints(solid, pick.ids[0], pick.ids[1], pick.ids[2])
  return null
}

function share(kind: SolidKind, d: Dims, area: number): PartLine {
  const total = factsOf(kind, d).area.value
  return {
    label: 'Share of the surface',
    value: `${Math.round((area / total) * 100)}%`,
    working: `${n2(area)} ÷ ${n2(total)} total surface area × 100`,
  }
}

function flatFace(kind: SolidKind, d: Dims, solid: Solid, fi: number): PartInfo | null {
  const polys = polygonsOf(solid)
  const poly = polys[fi]
  const info = describeSection(flatten(poly))
  if (!info) return null
  const n = normalOf(poly)
  const s = info.sides.map(r2)
  const A = info.area
  let area: PartLine = { label: 'Area', value: `${n2(A)} cm²` }
  let perimeter: PartLine = { label: 'Perimeter', value: `${n2(info.perimeter)} cm`, working: `${s.join(' + ')} = ${n2(info.perimeter)}` }

  if (info.name === 'Square') {
    area = { ...area, label: 'Area = s²', working: `${s[0]}² = ${n2(A)}` }
    perimeter = { ...perimeter, label: 'Perimeter = 4s', working: `4 × ${s[0]} = ${n2(info.perimeter)}` }
  } else if (info.name === 'Rectangle') {
    area = { ...area, label: 'Area = l × w', working: `${s[0]} × ${s[1]} = ${n2(A)}` }
    perimeter = { ...perimeter, label: 'Perimeter = 2(l + w)', working: `2(${s[0]} + ${s[1]}) = ${n2(info.perimeter)}` }
  } else if (info.name === 'Equilateral triangle') {
    area = { ...area, label: 'Area = (√3 ⁄ 4) × s²', working: `(√3 ⁄ 4) × ${s[0]}² = ${n2(A)}` }
    perimeter = { ...perimeter, label: 'Perimeter = 3s', working: `3 × ${s[0]} = ${n2(info.perimeter)}` }
  } else if (info.corners.length === 3) {
    // Base: the side that is different (the bottom of a pyramid's face), else the longest.
    const odd = info.sides.findIndex((x, i) => info.sides.filter((y, j) => j !== i && sameSize(x, y)).length === 0)
    const bi = odd >= 0 ? odd : info.sides.indexOf(Math.max(...info.sides))
    const base = info.sides[bi]
    const height = (2 * A) / base
    const why =
      kind === 'pyramid' ? ` · its height is the slant height √(h² + (s ÷ 2)²) = √(${d.c}² + ${n2(d.a / 2)}²) = ${n2(height)}` : ''
    area = { ...area, label: 'Area = ½ × base × height', working: `½ × ${n2(base)} × ${n2(height)} = ${n2(A)}${why}` }
  }

  const opposite = polys.findIndex((p, i) => i !== fi && dot(normalOf(p), n) < -0.999)
  const lines: PartLine[] = [
    { label: 'Shape', value: info.name },
    area,
    perimeter,
    {
      label: 'Angles',
      value: info.angles.map(dg).join(', '),
      working: `They add up to ${dg(info.angles.reduce((x, y) => x + y, 0))}`,
    },
    share(kind, d, A),
  ]
  if (opposite >= 0) lines.push({ label: 'Opposite face', value: `${faceName(solid, opposite)}, parallel to it and the same size` })
  const f = solid.faces[fi]
  lines.push({ label: 'Its edges', value: f.map((v, i) => edgeName(solid, v, f[(i + 1) % f.length])).join(', ') })
  return { title: `Face ${faceName(solid, fi)}`, what: `${info.name}, ${faceRole(solid, fi, n)}`, lines }
}

function curvedFace(kind: SolidKind, d: Dims, fi: number): PartInfo {
  const part = partOfFace(kind, fi)
  const r = d.a
  const h = d.c
  if (part !== 'curved') {
    const A = PI * r * r
    const name = part === 'top' ? 'Top' : part === 'bottom' ? 'Bottom' : 'Base'
    return {
      title: `${name} face`,
      what: `A flat circle, radius ${r} cm`,
      lines: [
        { label: 'Area = πr²', value: `${n2(A)} cm²`, working: `22/7 × ${r}² = ${n2(A)}` },
        { label: 'Circumference = 2πr', value: `${n2(2 * PI * r)} cm`, working: `2 × 22/7 × ${r} = ${n2(2 * PI * r)}` },
        { label: 'Diameter = 2r', value: `${n2(2 * r)} cm`, working: `2 × ${r} = ${n2(2 * r)}` },
        share(kind, d, A),
      ],
    }
  }
  if (kind === 'cylinder') {
    const A = 2 * PI * r * h
    return {
      title: 'Curved surface',
      what: 'The side of the cylinder, curved all the way round',
      lines: [
        { label: 'Area = 2πrh', value: `${n2(A)} cm²`, working: `2 × 22/7 × ${r} × ${h} = ${n2(A)}` },
        {
          label: 'Unrolled',
          value: `A rectangle ${n2(2 * PI * r)} cm by ${h} cm`,
          working: `Its length is the circumference 2πr; its width is the height h`,
        },
        share(kind, d, A),
      ],
    }
  }
  if (kind === 'cone') {
    const l = Math.hypot(r, h)
    const A = PI * r * l
    return {
      title: 'Curved surface',
      what: 'The sloping side of the cone',
      lines: [
        { label: 'Slant height l = √(r² + h²)', value: `${n2(l)} cm`, working: `√(${r}² + ${h}²) = √${n2(r * r + h * h)} = ${n2(l)}` },
        { label: 'Area = πrl', value: `${n2(A)} cm²`, working: `22/7 × ${r} × ${n2(l)} = ${n2(A)}` },
        {
          label: 'Unrolled',
          value: `A sector, radius ${n2(l)} cm, angle ${dg((360 * r) / l)}`,
          working: `Angle = r ÷ l × 360° = ${r} ÷ ${n2(l)} × 360°`,
        },
        share(kind, d, A),
      ],
    }
  }
  const A = 4 * PI * r * r
  return {
    title: 'Curved surface',
    what: 'A sphere has one face, no edges and no corners',
    lines: [
      { label: 'Area = 4πr²', value: `${n2(A)} cm²`, working: `4 × 22/7 × ${r}² = ${n2(A)}` },
      {
        label: 'Great circle = πr²',
        value: `${n2(PI * r * r)} cm²`,
        working: 'The biggest circle you can cut through the middle. The surface is exactly 4 of them.',
      },
      { label: 'Distance round = 2πr', value: `${n2(2 * PI * r)} cm`, working: `2 × 22/7 × ${r}` },
    ],
  }
}

function rim(kind: SolidKind, d: Dims): PartInfo {
  const r = d.a
  const C = 2 * PI * r
  return {
    title: 'Rim',
    what: kind === 'cone' ? 'The curved edge where the base meets the sloping side' : 'A curved edge, where a flat circle meets the curved surface',
    lines: [
      { label: 'Length = 2πr', value: `${n2(C)} cm`, working: `2 × 22/7 × ${r} = ${n2(C)}` },
      { label: 'Radius', value: `${r} cm` },
      kind === 'cone'
        ? { label: 'Angle between base and side', value: dg(toDeg(Math.atan(d.c / r))), working: `tan θ = h ÷ r = ${d.c} ÷ ${r} = ${n2(d.c / r)}` }
        : { label: 'Angle between the faces', value: '90°', working: 'The flat circle meets the side at a right angle' },
    ],
  }
}

function edgeWorking(kind: SolidKind, d: Dims, solid: Solid, a: number, b: number): PartLine {
  const L = len(sub(solid.vertices[a], solid.vertices[b]))
  const value = `${n2(L)} cm`
  switch (kind) {
    case 'cube':
      return { label: 'Length', value, working: `Every edge of a cube is the side s = ${d.a} cm` }
    case 'cuboid': {
      const [dx, dy] = sub(solid.vertices[a], solid.vertices[b]).map(Math.abs)
      const which = dx > 1e-9 ? 'the length l' : dy > 1e-9 ? 'the height h' : 'the width w'
      return { label: 'Length', value, working: `This edge is ${which} of the cuboid` }
    }
    case 'pyramid': {
      if (a !== 4 && b !== 4) return { label: 'Length', value, working: `A side of the square base, s = ${d.a} cm` }
      const half = d.a / Math.SQRT2
      return {
        label: 'Length = √(h² + (half diagonal)²)',
        value,
        working: `Half the base diagonal = s ÷ √2 = ${d.a} ÷ √2 = ${n2(half)}, so √(${d.c}² + ${n2(half)}²) = ${n2(L)}`,
      }
    }
    case 'prism':
      return (a < 3) === (b < 3)
        ? { label: 'Length', value, working: `A side of the triangular end, s = ${d.a} cm` }
        : { label: 'Length', value, working: `It runs the length of the prism, l = ${d.b} cm` }
    default:
      return { label: 'Length', value }
  }
}

function edge(kind: SolidKind, d: Dims, solid: Solid, a: number, b: number): PartInfo {
  const [fa, fb] = facesWith(solid, a, b)
  const polys = polygonsOf(solid)
  const between = 180 - toDeg(Math.acos(Math.max(-1, Math.min(1, dot(normalOf(polys[fa]), normalOf(polys[fb]))))))
  const dir = sub(solid.vertices[b], solid.vertices[a])
  const parallel = edgesOf(solid)
    .filter(([p, q]) => !((p === a && q === b) || (p === b && q === a)))
    .filter(([p, q]) => {
      const e = sub(solid.vertices[q], solid.vertices[p])
      return Math.abs(dot(e, dir)) / (len(e) * len(dir)) > 0.9999
    })
    .map(([p, q]) => edgeName(solid, p, q))
  const vertical = Math.abs(dir[1]) / len(dir) > 0.9999
  const flat = Math.abs(dir[1]) / len(dir) < 1e-6
  const lines: PartLine[] = [
    edgeWorking(kind, d, solid, a, b),
    { label: 'It joins', value: `Face ${faceName(solid, fa)} and face ${faceName(solid, fb)}` },
    { label: 'Angle between those faces', value: dg(between), working: between === 90 || Math.abs(between - 90) < 0.05 ? 'A right angle' : undefined },
    { label: 'Ends', value: `Corner ${solid.letters[a]} and corner ${solid.letters[b]}` },
  ]
  if (parallel.length) lines.push({ label: 'Parallel to', value: parallel.join(', ') })
  return {
    title: `Edge ${edgeName(solid, a, b)}`,
    what: `A straight edge where two faces meet${vertical ? ', standing upright' : flat ? ', lying level' : ', sloping'}`,
    lines,
  }
}

function corner(solid: Solid, v: number): PartInfo {
  const edges = edgesOf(solid).filter(([p, q]) => p === v || q === v)
  const faces = facesWith(solid, v)
  const angles = faces.map((fi) => {
    const f = solid.faces[fi]
    const i = f.indexOf(v)
    const prev = f[(i - 1 + f.length) % f.length]
    const next = f[(i + 1) % f.length]
    return { fi, deg: angle3(solid.vertices[prev], solid.vertices[v], solid.vertices[next]) }
  })
  const sum = angles.reduce((s, x) => s + x.deg, 0)
  const low = Math.min(...solid.vertices.map((p) => p[1]))
  const name = solid.letters[v]
  return {
    title: `Corner ${name}`,
    what: `A vertex, where ${edges.length} edges and ${faces.length} faces meet`,
    lines: [
      {
        label: 'Edges that meet here',
        value: edges.map(([p, q]) => `${name}${solid.letters[p === v ? q : p]}`).join(', '),
        working: edges.map(([p, q]) => `${name}${solid.letters[p === v ? q : p]} = ${n2(len(sub(solid.vertices[p], solid.vertices[q])))} cm`).join(' · '),
      },
      { label: 'Faces that meet here', value: faces.map((fi) => faceName(solid, fi)).join(', ') },
      {
        label: 'Angles at this corner',
        value: angles.map((x) => dg(x.deg)).join(' + ') + ` = ${dg(sum)}`,
        working: `Less than 360°, which is why the corner points outwards. ${angles.map((x) => `In ${faceName(solid, x.fi)}: ${dg(x.deg)}`).join(' · ')}`,
      },
      { label: 'Height above the base', value: `${n2(solid.vertices[v][1] - low)} cm` },
    ],
    hint: 'Tap another corner to measure the distance to it.',
  }
}

function apex(d: Dims): PartInfo {
  const r = d.a
  const h = d.c
  const l = Math.hypot(r, h)
  return {
    title: 'Apex',
    what: 'The tip of the cone, its only vertex',
    lines: [
      { label: 'Height above the base, h', value: `${h} cm`, working: 'Straight down to the centre of the base' },
      { label: 'Slant height to the rim, l = √(r² + h²)', value: `${n2(l)} cm`, working: `√(${r}² + ${h}²) = √${n2(r * r + h * h)} = ${n2(l)}` },
      {
        label: 'Half the angle at the tip',
        value: dg(toDeg(Math.atan(r / h))),
        working: `tan θ = r ÷ h = ${r} ÷ ${h} = ${n2(r / h)}, so the full angle is ${dg(2 * toDeg(Math.atan(r / h)))}`,
      },
    ],
  }
}

function distance(solid: Solid, a: number, b: number): PartLine {
  const delta = sub(solid.vertices[b], solid.vertices[a]).map((x) => r2(Math.abs(x))).filter((x) => x > 0)
  const L = len(sub(solid.vertices[a], solid.vertices[b]))
  const name = `${pointName(solid, a)}${pointName(solid, b)}`
  if (delta.length <= 1) return { label: `Distance ${name}`, value: `${n2(L)} cm` }
  return {
    label: `Distance ${name}, by Pythagoras`,
    value: `${n2(L)} cm`,
    working: `√(${delta.map((x) => `${x}²`).join(' + ')}) = √${n2(delta.reduce((s, x) => s + x * x, 0))} = ${n2(L)}`,
  }
}

function twoPoints(solid: Solid, a: number, b: number): PartInfo {
  const isEdge = edgesOf(solid).some(([p, q]) => (p === a && q === b) || (p === b && q === a))
  const face = facesWith(solid, a, b)[0]
  const what = isEdge
    ? `An edge of the solid`
    : face !== undefined
      ? `A diagonal across face ${faceName(solid, face)}`
      : 'A space diagonal: it runs through the inside of the solid'
  const mid = centroid([solid.vertices[a], solid.vertices[b]])
  const low = Math.min(...solid.vertices.map((p) => p[1]))
  return {
    title: `Line ${pointName(solid, a)}${pointName(solid, b)}`,
    what,
    lines: [distance(solid, a, b), { label: 'Height of its middle above the base', value: `${n2(mid[1] - low)} cm` }],
    hint: 'Tap a third corner to make a triangle and find the angle.',
  }
}

function threePoints(solid: Solid, a: number, b: number, c: number): PartInfo {
  const [A, B, C] = [a, b, c].map((i) => solid.vertices[i])
  const [na, nb, nc] = [a, b, c].map((i) => pointName(solid, i))
  const ba = len(sub(A, B))
  const bc = len(sub(C, B))
  const theta = angle3(A, B, C)
  const area = len(cross(sub(A, B), sub(C, B))) / 2
  const info = describeSection(flatten([A, B, C]))
  const face = facesWith(solid, a, b, c)[0]
  return {
    title: `Triangle ${na}${nb}${nc}`,
    what: `${info?.name ?? 'Triangle'}${face !== undefined ? `, lying on face ${faceName(solid, face)}` : ', cutting through the solid'}`,
    lines: [
      distance(solid, a, b),
      distance(solid, b, c),
      distance(solid, a, c),
      {
        label: `Angle ${na}${nb}${nc}, at ${nb}`,
        value: dg(theta),
        working: `cos θ = (${nb}${na}² + ${nb}${nc}² − ${na}${nc}²) ÷ (2 × ${nb}${na} × ${nb}${nc}), the cosine rule`,
      },
      {
        label: 'Area = ½ × a × c × sin θ',
        value: `${n2(area)} cm²`,
        working: `½ × ${n2(ba)} × ${n2(bc)} × sin ${dg(theta)} = ${n2(area)}`,
      },
    ],
    hint: 'Tap any corner to start again.',
  }
}
