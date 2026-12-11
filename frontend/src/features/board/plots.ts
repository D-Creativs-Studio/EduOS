// Plots for the BoardOS graph tool, built from formula text.
import { readFormula, readPoint } from './expr'
import type { Fn, Fn2, Formula } from './expr'

// Theme colours (index.css), so each curve reads on the light board and the dark one.
export const PLOT_COLOURS = ['var(--plot-0)', 'var(--plot-1)', 'var(--plot-2)', 'var(--plot-3)', 'var(--plot-4)', 'var(--plot-5)']

export interface Param {
  name: string
  /** As the teacher wrote it: "A" or "a". */
  shown: string
  value: number
  /** The value it started at, so the board can show how the curve moved. */
  start: number
}

export interface Plot {
  id: number
  label: string
  fn: Fn
  colour: string
  params: Param[]
  make: Formula['withValues']
  /** The parsed formula, for calculus. */
  tree: Formula['tree']
  /** Read from the teacher's handwriting. */
  fromInk?: boolean
  /**
   * An equation mixing x and y ("x² + y² = 25"), drawn where this is 0.
   * `fn` is empty for these, and the calculus tools leave them out.
   */
  implicit?: Fn2
  makeImplicit?: (values: Record<string, number>) => Fn2
}

export interface Mark {
  x: number
  y: number
}

let nextId = 1

export function plotFrom(f: Formula, colour: string, fromInk = false): Plot {
  const params = f.params.map((p) => ({ ...p, value: 1, start: 1 }))
  const makeImplicit = f.implicit?.withValues
  return {
    id: nextId++,
    label: f.label,
    fn: f.fn,
    colour,
    params,
    make: f.withValues,
    tree: f.tree,
    fromInk,
    implicit: makeImplicit?.(Object.fromEntries(params.map((p) => [p.name, p.value]))),
    makeImplicit,
  }
}

const valuesOf = (params: Param[], key: 'value' | 'start') =>
  Object.fromEntries(params.map((p) => [p.name, p[key]]))

/** The plot with one parameter changed. */
export function withParam(plot: Plot, name: string, value: number): Plot {
  const params = plot.params.map((p) => (p.name === name ? { ...p, value } : p))
  const values = valuesOf(params, 'value')
  return { ...plot, params, fn: plot.make(values), implicit: plot.makeImplicit?.(values) }
}

/** The curve as it was before any slider moved, or null if nothing moved. */
export function ghostOf(plot: Plot): Fn | null {
  if (!plot.params.some((p) => p.value !== p.start)) return null
  return plot.make(valuesOf(plot.params, 'start'))
}

/** The same, for an implicit curve. */
export function implicitGhostOf(plot: Plot): Fn2 | null {
  if (!plot.makeImplicit || !plot.params.some((p) => p.value !== p.start)) return null
  return plot.makeImplicit(valuesOf(plot.params, 'start'))
}

/** Build plots from formula text; bad formulas are skipped. */
export function plotsFrom(formulas: string[] = [], start = 0): Plot[] {
  const out: Plot[] = []
  formulas.forEach((text, i) => {
    const r = readFormula(text)
    if ('fn' in r) out.push(plotFrom(r, PLOT_COLOURS[(start + i) % PLOT_COLOURS.length]))
  })
  return out
}

export function marksFrom(points: string[] = []): Mark[] {
  return points.map(readPoint).filter((p): p is Mark => p !== null)
}
