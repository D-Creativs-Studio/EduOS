// Draws implicit curves such as "x² + y² = 25" or "x⁴ + y⁴ − 4x²y + y² = 0":
// every point where F(x, y) = left − right is zero. Marching squares: sample
// F on a grid of small screen cells, and wherever the sign changes along a
// cell's edge, the curve crosses that edge. Join the crossings in each cell.
import type { Fn2 } from './expr'

/** Screen pixels per grid cell. Smaller is smoother and slower. */
const CELL = 4

/**
 * The SVG path of F = 0 over the visible screen.
 * `fromX` / `fromY` turn screen pixels into graph units.
 */
export function traceImplicit(
  F: Fn2,
  w: number,
  h: number,
  fromX: (px: number) => number,
  fromY: (py: number) => number,
): string {
  const cols = Math.ceil(w / CELL)
  const rows = Math.ceil(h / CELL)
  const stride = cols + 1
  const v = new Float64Array(stride * (rows + 1))
  const gx = new Float64Array(stride)
  for (let i = 0; i <= cols; i++) gx[i] = fromX(i * CELL)
  for (let j = 0; j <= rows; j++) {
    const y = fromY(j * CELL)
    for (let i = 0; i <= cols; i++) v[j * stride + i] = F(gx[i], y)
  }

  let d = ''
  const pts: number[] = []

  /**
   * Where the curve crosses the edge from (x0, y0) to (x1, y1), in pixels,
   * if it does. Skips a sign change that comes from a division by zero
   * (F blows up instead of passing through 0).
   */
  const cross = (x0: number, y0: number, f0: number, x1: number, y1: number, f1: number) => {
    if ((f0 < 0) === (f1 < 0)) return
    const t = f0 / (f0 - f1)
    const px = x0 + (x1 - x0) * t
    const py = y0 + (y1 - y0) * t
    const at = F(fromX(px), fromY(py))
    if (!(Math.abs(at) <= Math.max(Math.abs(f0), Math.abs(f1)))) return
    pts.push(px, py)
  }

  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = v[j * stride + i] // top left
      const b = v[j * stride + i + 1] // top right
      const c = v[(j + 1) * stride + i + 1] // bottom right
      const e = v[(j + 1) * stride + i] // bottom left
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c) || !Number.isFinite(e)) continue
      // Quick skip: all corners on one side, so no crossing in this cell.
      const neg = (a < 0 ? 1 : 0) + (b < 0 ? 1 : 0) + (c < 0 ? 1 : 0) + (e < 0 ? 1 : 0)
      if (neg === 0 || neg === 4) continue

      const x0 = i * CELL
      const y0 = j * CELL
      const x1 = x0 + CELL
      const y1 = y0 + CELL
      pts.length = 0
      cross(x0, y0, a, x1, y0, b) // top
      cross(x1, y0, b, x1, y1, c) // right
      cross(x0, y1, e, x1, y1, c) // bottom
      cross(x0, y0, a, x0, y1, e) // left
      // Two crossings: one segment. Four (a saddle): two segments.
      for (let k = 0; k + 3 < pts.length; k += 4) {
        d += `M${pts[k].toFixed(1)} ${pts[k + 1].toFixed(1)}L${pts[k + 2].toFixed(1)} ${pts[k + 3].toFixed(1)}`
      }
    }
  }
  return d
}
