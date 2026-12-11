// Machines for BoardOS: a gear train and a four-stroke engine, worked out
// the way mechanics and thermodynamics classes teach them. Pure numbers;
// machines-tool.tsx animates them.

/* ---------- Gears ---------- */

/**
 * The angle of a gear that meshes with another, placed at direction `dir`
 * from it. Teeth sit centred at 0, 2π/N, …, so this puts a gap of the new
 * gear where a tooth of the other gear reaches across, and rolls the two
 * pitch circles together without slipping.
 */
export function meshAngle(prev: { angle: number; teeth: number }, teeth: number, dir: number) {
  return dir + Math.PI - Math.PI / teeth - (prev.angle - dir) * (prev.teeth / teeth)
}

export interface GearTrain {
  driver: number
  driven: number
  /** Teeth on an idler between them, or 0 for none. */
  idler: number
  module: number
  rpm: number
  /** Input torque, N·m. */
  torque: number
}

export function gearTrainFacts(g: GearTrain) {
  const ratio = g.driven / g.driver
  const outRpm = g.rpm / ratio
  const outTorque = g.torque * ratio
  const d1 = g.module * g.driver
  const v = (Math.PI * d1 * g.rpm) / 60000
  const power = (2 * Math.PI * g.rpm * g.torque) / 60
  const centre = g.idler ? (g.module * (g.driver + g.idler)) / 2 + (g.module * (g.idler + g.driven)) / 2 : (g.module * (g.driver + g.driven)) / 2
  return { ratio, outRpm, outTorque, d1, v, power, centre, sameWay: g.idler > 0 }
}

/* ---------- The four-stroke engine ---------- */

export interface Engine {
  /** mm */
  bore: number
  stroke: number
  /** Connecting rod length, centre to centre, mm. */
  rod: number
  /** Compression ratio. */
  cr: number
  rpm: number
  cylinders: 1 | 4
}

export const STROKES = [
  { name: 'Intake', from: 0, colour: '#38bdf8', what: 'The piston moves down with the intake valve open, drawing in fuel and air.' },
  { name: 'Compression', from: 180, colour: '#a78bfa', what: 'Both valves are shut. The piston moves up and squeezes the mixture into a small space.' },
  { name: 'Power', from: 360, colour: '#f97316', what: 'The spark plug fires at the top. The burning gas pushes the piston down: the one stroke that does work.' },
  { name: 'Exhaust', from: 540, colour: '#9ca3af', what: 'The exhaust valve opens and the piston pushes the burnt gas out.' },
] as const

/** Where cylinder 1 is in its 720° cycle when cylinder c (0-based) is at 0°: firing order 1-3-4-2. */
export const FIRING_OFFSET = [0, 540, 180, 360]

const wrap = (deg: number, m: number) => ((deg % m) + m) % m

export const strokeAt = (cycleDeg: number) => STROKES[Math.floor(wrap(cycleDeg, 720) / 180)]

const rad = (deg: number) => (deg * Math.PI) / 180

/** Height of the piston pin above the crank centre, at crank angle θ from top dead centre. */
export function pinHeight(e: Engine, crankDeg: number) {
  const r = e.stroke / 2
  const t = rad(crankDeg)
  return r * Math.cos(t) + Math.sqrt(e.rod ** 2 - (r * Math.sin(t)) ** 2)
}

/** How far the piston is below top dead centre, mm. */
export function pistonDrop(e: Engine, crankDeg: number) {
  return e.stroke / 2 + e.rod - pinHeight(e, crankDeg)
}

/** Piston speed, m/s (positive going down). */
export function pistonSpeed(e: Engine, crankDeg: number) {
  const r = e.stroke / 2
  const t = rad(crankDeg)
  const w = (e.rpm * 2 * Math.PI) / 60
  return (r * w * (Math.sin(t) + (r * Math.sin(2 * t)) / (2 * Math.sqrt(e.rod ** 2 - (r * Math.sin(t)) ** 2)))) / 1000
}

/** How far a valve is open, 0 to 1, at a point in the 720° cycle. */
export function valveLift(cycleDeg: number, which: 'intake' | 'exhaust') {
  const c = wrap(cycleDeg, 720)
  // Valves open a little early and close a little late, as real cams do.
  const [open, close] = which === 'intake' ? [-10, 200] : [520, 730]
  const at = which === 'intake' && c > 600 ? c - 720 : which === 'exhaust' && c < 100 ? c + 720 : c
  if (at <= open || at >= close) return 0
  return Math.sin(((at - open) / (close - open)) * Math.PI)
}

export function engineSizes(e: Engine) {
  const area = (Math.PI * e.bore ** 2) / 4
  const swept = (area * e.stroke) / 1000 // cm³
  const clearance = swept / (e.cr - 1)
  const gamma = 1.4
  return {
    area,
    swept,
    clearance,
    capacity: swept * e.cylinders,
    efficiency: 1 - 1 / e.cr ** (gamma - 1),
    meanSpeed: (2 * e.stroke * e.rpm) / 60000,
    powerStrokes: (e.rpm / 2) * e.cylinders,
  }
}

/** Gas volume above the piston, cm³. */
export function cylinderVolume(e: Engine, cycleDeg: number) {
  const s = engineSizes(e)
  return s.clearance + (s.area * pistonDrop(e, wrap(cycleDeg, 360))) / 1000
}

/**
 * Pressure in the cylinder, bar: an ideal Otto cycle (γ = 1.4) with the heat
 * of burning added at top dead centre. Close enough to show its shape.
 */
export function cylinderPressure(e: Engine, cycleDeg: number) {
  const c = wrap(cycleDeg, 720)
  const s = engineSizes(e)
  const V = cylinderVolume(e, c)
  const Vmax = s.clearance + s.swept
  const g = 1.4
  if (c < 180) return 0.95
  if (c < 360) return 0.95 * (Vmax / V) ** g
  if (c < 540) {
    const peak = 0.95 * e.cr ** g * 2.6
    return Math.max(1.05, peak * (s.clearance / V) ** g)
  }
  return 1.1
}

export const wrapDeg = wrap

/** Angle of the connecting rod from upright, radians. */
export function rodAngle(e: Engine, crankDeg: number) {
  const r = e.stroke / 2
  return Math.asin((r * Math.sin(rad(crankDeg))) / e.rod)
}

/** Gas force on the piston crown, N: pressure above it less about 1 bar below. */
export function pistonForce(e: Engine, cycleDeg: number) {
  return (cylinderPressure(e, cycleDeg) - 1) * 0.1 * engineSizes(e).area
}

/** Turning effort one cylinder gives the crankshaft, N·m: F r sin(θ + φ) / cos φ. */
export function crankTorque(e: Engine, cycleDeg: number) {
  const theta = wrap(cycleDeg, 360)
  const phi = rodAngle(e, theta)
  return (pistonForce(e, cycleDeg) * (e.stroke / 2) * Math.sin(rad(theta) + phi)) / Math.cos(phi) / 1000
}

/** Work the gas does on the piston in one 720° cycle, J: ∮p dV. */
export function cycleWork(e: Engine) {
  const n = 1440
  let w = 0
  for (let i = 0; i < n; i++) {
    const a = (i * 720) / n
    const b = ((i + 1) * 720) / n
    w += ((cylinderPressure(e, a) + cylinderPressure(e, b - 1e-9)) / 2) * (cylinderVolume(e, b) - cylinderVolume(e, a))
  }
  return w * 0.1 // bar·cm³ → J
}

/** Keep an engine's sizes in a range that can be built and drawn. */
export function fixEngine(e: Engine): Engine {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  const bore = clamp(e.bore, 30, 160)
  const stroke = clamp(e.stroke, 30, 160)
  return {
    ...e,
    bore,
    stroke,
    rod: clamp(e.rod, minRod(bore, stroke), 4 * stroke),
    cr: clamp(e.cr, 4, 22),
    rpm: clamp(e.rpm, 300, 9000),
  }
}

/** The shortest rod that keeps the piston skirt clear of the crank. */
export const minRod = (bore: number, stroke: number) => Math.ceil(Math.max(1.25 * stroke, 1.1 * stroke + 0.4 * bore))

export function fixTrain(g: GearTrain): GearTrain {
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v)))
  return {
    driver: clamp(g.driver, 10, 80),
    driven: clamp(g.driven, 10, 120),
    idler: g.idler ? clamp(g.idler, 10, 60) : 0,
    module: Math.min(10, Math.max(1, g.module)),
    rpm: Math.min(6000, Math.max(1, g.rpm)),
    torque: Math.min(5000, Math.max(0.1, g.torque)),
  }
}
