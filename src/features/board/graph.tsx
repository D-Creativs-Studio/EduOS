// The BoardOS graph tool: an x/y grid that plots formulas and points.
// Formulas go through our own parser (expr.ts), never eval.
import { Box, LineChart, Minus, Pause, Play, Plus, RotateCcw, Trash2, Undo2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, PointerEvent as ReactPointerEvent, WheelEvent } from 'react'
import { cn } from '@/lib/utils'
import { fnOf, readFormula, readPoint } from './expr'
import type { Fn } from './expr'
import { antiderivative, derivative, show as showTree, simpson, turningPoints } from './calculus'
import { useSize } from './use-size'
import { Area, IconButton, Panel, Sidebar } from './board-ui'
import { PLOT_COLOURS, ghostOf, implicitGhostOf, marksFrom, plotFrom, plotsFrom, withParam } from './plots'
import { traceImplicit } from './implicit'
import type { Mark, Plot } from './plots'

interface View {
  /** Centre of the screen, in graph units. */
  cx: number
  cy: number
  /** Graph units across the width. */
  span: number
}

const HOME: View = { cx: 0, cy: 0, span: 20 }

/** Calculus drawn over the graph: a shaded area, a tangent, the gradient curve, key points. */
export interface CalcExtras {
  colour: string
  gradient?: Fn
  tangent?: { x: number; y: number; m: number }
  area?: { fn: Fn; a: number; b: number }
  points?: { x: number; y: number; label: string }[]
}

function niceStep(min: number) {
  const pow = 10 ** Math.floor(Math.log10(min))
  for (const f of [1, 2, 5, 10]) if (f * pow >= min) return f * pow
  return 10 * pow
}

const fmt = (n: number) => {
  const r = Math.round(n * 1000) / 1000
  return Object.is(r, -0) ? '0' : String(r).replace('-', '−')
}

/** The grid and curves. Interactive: drag to move, wheel to zoom. */
export function GraphCanvas({
  plots,
  marks = [],
  view: controlled,
  onView,
  interactive = false,
  className,
  extras,
}: {
  plots: Plot[]
  marks?: Mark[]
  extras?: CalcExtras
  view?: View
  onView?: (v: View) => void
  interactive?: boolean
  className?: string
}) {
  const [ref, { w, h }] = useSize<HTMLDivElement>()
  const view = controlled ?? HOME
  const unit = w ? w / view.span : 1
  const toX = (x: number) => w / 2 + (x - view.cx) * unit
  const toY = (y: number) => h / 2 - (y - view.cy) * unit
  const fromX = (px: number) => view.cx + (px - w / 2) / unit
  const fromY = (py: number) => view.cy - (py - h / 2) / unit
  const [cursor, setCursor] = useState<Mark | null>(null)
  const drag = useRef<{ x: number; y: number; view: View } | null>(null)

  const grid = useMemo(() => {
    if (!w || !h) return null
    const step = niceStep(46 / unit)
    const xs: number[] = []
    const ys: number[] = []
    for (let x = Math.ceil(fromX(0) / step) * step; x <= fromX(w); x += step) xs.push(x)
    for (let y = Math.ceil(fromY(h) / step) * step; y <= fromY(0); y += step) ys.push(y)
    return { step, xs, ys }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, view.cx, view.cy, view.span])

  const paths = useMemo(() => {
    if (!w || !h) return []
    const at = (fn: (x: number) => number, px: number) => toY(fn(fromX(px)))
    const trace = (fn: (x: number) => number) => {
      // Sample every 2px, and more finely wherever the curve moves fast
      // between two samples (sin(x²) far from 0, steep sides near an
      // asymptote), so quick wiggles don't turn into jagged zig-zags.
      const xs: number[] = []
      const ys: number[] = []
      let lastPx = 0
      let lastPy = at(fn, 0)
      xs.push(0)
      ys.push(lastPy)
      for (let px = 2; px <= w; px += 2) {
        const py = at(fn, px)
        const jump = Math.abs(py - lastPy)
        if (jump > 6 && jump < h * 1.2) {
          const n = Math.min(12, Math.ceil(jump / 6))
          for (let i = 1; i < n; i++) {
            const sx = lastPx + (2 * i) / n
            xs.push(sx)
            ys.push(at(fn, sx))
          }
        }
        xs.push(px)
        ys.push(py)
        lastPx = px
        lastPy = py
      }
      let d = ''
      let prev: number | null = null
      for (let i = 0; i < xs.length; i++) {
        const py = ys[i]
        if (!Number.isFinite(py) || Math.abs(py) > h * 20) {
          prev = null
          continue
        }
        // A jump across the screen is an asymptote, not part of the curve.
        d += `${prev === null || Math.abs(py - prev) > h * 1.2 ? 'M' : 'L'}${xs[i].toFixed(1)} ${py.toFixed(1)}`
        prev = py
      }
      return d
    }
    return plots.map((p) => {
      if (p.implicit) {
        const ghost = implicitGhostOf(p)
        return {
          id: p.id,
          d: traceImplicit(p.implicit, w, h, fromX, fromY),
          ghost: ghost ? traceImplicit(ghost, w, h, fromX, fromY) : '',
          colour: p.colour,
        }
      }
      const ghost = ghostOf(p)
      return { id: p.id, d: trace(p.fn), ghost: ghost ? trace(ghost) : '', colour: p.colour }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plots, w, h, view.cx, view.cy, view.span])

  const calc = useMemo(() => {
    if (!w || !h || !extras) return null
    let gradient = ''
    if (extras.gradient) {
      let prev: number | null = null
      for (let px = 0; px <= w; px += 2) {
        const py = toY(extras.gradient(fromX(px)))
        if (!Number.isFinite(py) || Math.abs(py) > h * 20) {
          prev = null
          continue
        }
        gradient += `${prev === null || Math.abs(py - prev) > h * 1.2 ? 'M' : 'L'}${px} ${py.toFixed(1)}`
        prev = py
      }
    }
    let area = ''
    if (extras.area) {
      const { fn, a, b } = extras.area
      const lo = Math.min(a, b)
      const hi = Math.max(a, b)
      const steps = Math.max(2, Math.ceil(((hi - lo) * unit) / 3))
      const pts: string[] = [`${toX(lo).toFixed(1)} ${toY(0).toFixed(1)}`]
      for (let i = 0; i <= steps; i++) {
        const x = lo + ((hi - lo) * i) / steps
        const y = fn(x)
        const py = Number.isFinite(y) ? Math.max(-h * 4, Math.min(h * 5, toY(y))) : toY(0)
        pts.push(`${toX(x).toFixed(1)} ${py.toFixed(1)}`)
      }
      pts.push(`${toX(hi).toFixed(1)} ${toY(0).toFixed(1)}`)
      area = `M${pts.join('L')}Z`
    }
    return { gradient, area }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [extras, w, h, view.cx, view.cy, view.span])

  // Axes stay on screen, pinned to an edge when the origin is off to one side.
  const axisY = Math.min(Math.max(toY(0), 0), h)
  const axisX = Math.min(Math.max(toX(0), 0), w)
  const labelBelow = axisY < h - 24

  function down(e: ReactPointerEvent<SVGSVGElement>) {
    if (!interactive) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, view }
  }
  function move(e: ReactPointerEvent<SVGSVGElement>) {
    if (!interactive) return
    const box = e.currentTarget.getBoundingClientRect()
    setCursor({ x: fromX(e.clientX - box.left), y: fromY(e.clientY - box.top) })
    const start = drag.current
    if (!start || !onView) return
    const u = w / start.view.span
    onView({
      ...start.view,
      cx: start.view.cx - (e.clientX - start.x) / u,
      cy: start.view.cy + (e.clientY - start.y) / u,
    })
  }
  function wheel(e: WheelEvent<SVGSVGElement>) {
    if (!interactive || !onView) return
    const factor = e.deltaY > 0 ? 1.12 : 1 / 1.12
    onView({ ...view, span: Math.min(400, Math.max(2, view.span * factor)) })
  }

  return (
    <div ref={ref} className={cn('relative overflow-hidden', className)}>
      {w && h && grid ? (
        <svg
          width={w}
          height={h}
          viewBox={`0 0 ${w} ${h}`}
          className={cn('block select-none', interactive && 'cursor-grab touch-none active:cursor-grabbing')}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onPointerLeave={() => setCursor(null)}
          onWheel={wheel}
          role="img"
          aria-label={plots.length ? `Graph of ${plots.map((p) => p.label).join(', ')}` : 'Empty graph'}
        >
          {grid.xs.map((x) => (
            <line key={`gx${x}`} x1={toX(x)} x2={toX(x)} y1={0} y2={h} stroke="rgb(var(--b-ink-rgb) / 0.08)" />
          ))}
          {grid.ys.map((y) => (
            <line key={`gy${y}`} y1={toY(y)} y2={toY(y)} x1={0} x2={w} stroke="rgb(var(--b-ink-rgb) / 0.08)" />
          ))}
          <line x1={0} x2={w} y1={axisY} y2={axisY} stroke="rgb(var(--b-ink-rgb) / 0.7)" strokeWidth={1.5} />
          <line y1={0} y2={h} x1={axisX} x2={axisX} stroke="rgb(var(--b-ink-rgb) / 0.7)" strokeWidth={1.5} />
          <text x={w - 14} y={axisY - 10} fill="var(--b-ink)" fontSize={18} fontStyle="italic" textAnchor="end">
            x
          </text>
          <text x={axisX + 12} y={20} fill="var(--b-ink)" fontSize={18} fontStyle="italic">
            y
          </text>
          {grid.xs.map((x) =>
            Math.abs(x) < grid.step / 2 || toX(x) < 14 || toX(x) > w - 14 ? null : (
              <text
                key={`lx${x}`}
                x={toX(x)}
                y={labelBelow ? axisY + 18 : axisY - 8}
                fill="rgb(var(--b-ink-rgb) / 0.6)"
                fontSize={12}
                textAnchor="middle"
              >
                {fmt(x)}
              </text>
            ),
          )}
          {grid.ys.map((y) =>
            Math.abs(y) < grid.step / 2 || toY(y) < 12 || toY(y) > h - 8 ? null : (
              <text
                key={`ly${y}`}
                x={axisX > 40 ? axisX - 7 : axisX + 7}
                y={toY(y) + 4}
                fill="rgb(var(--b-ink-rgb) / 0.6)"
                fontSize={12}
                textAnchor={axisX > 40 ? 'end' : 'start'}
              >
                {fmt(y)}
              </text>
            ),
          )}
          {toX(0) > 0 && toX(0) < w && toY(0) > 0 && toY(0) < h ? (
            <text x={toX(0) - 7} y={toY(0) + 16} fill="rgb(var(--b-ink-rgb) / 0.6)" fontSize={12} textAnchor="end">
              0
            </text>
          ) : null}
          {calc?.area && extras?.area ? (
            <g>
              <path d={calc.area} fill={extras.colour} fillOpacity={0.22} stroke="none" />
              {[extras.area.a, extras.area.b].map((x, i) => (
                <line key={i} x1={toX(x)} x2={toX(x)} y1={toY(0)} y2={toY(extras.area!.fn(x))} stroke={extras.colour} strokeWidth={1.5} strokeDasharray="4 4" />
              ))}
            </g>
          ) : null}
          {paths.map((p) =>
            p.ghost ? (
              <path
                key={`ghost${p.id}`}
                d={p.ghost}
                fill="none"
                stroke={p.colour}
                strokeOpacity={0.35}
                strokeWidth={2}
                strokeDasharray="6 6"
              />
            ) : null,
          )}
          {paths.map((p) => (
            <path
              key={p.id}
              d={p.d}
              fill="none"
              stroke={p.colour}
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
              pathLength={1}
              className="board-draw-in"
            />
          ))}
          {calc?.gradient && extras ? (
            <path d={calc.gradient} fill="none" stroke={extras.colour} strokeOpacity={0.75} strokeWidth={2.5} strokeDasharray="10 6" />
          ) : null}
          {extras?.tangent ? (
            <line
              x1={0}
              x2={w}
              y1={toY(extras.tangent.y + extras.tangent.m * (fromX(0) - extras.tangent.x))}
              y2={toY(extras.tangent.y + extras.tangent.m * (fromX(w) - extras.tangent.x))}
              stroke="white"
              strokeWidth={2}
              strokeOpacity={0.9}
            />
          ) : null}
          {extras?.points?.map((p, i) => (
            <g key={`cp${i}`}>
              <circle cx={toX(p.x)} cy={toY(p.y)} r={7} fill={extras.colour} stroke="#1a1a1a" strokeWidth={2} />
              <text x={toX(p.x) + 11} y={toY(p.y) - 11} fill="var(--b-ink)" fontSize={14} fontWeight={700} stroke="var(--b-work)" strokeWidth={4} paintOrder="stroke">
                {p.label}
              </text>
            </g>
          ))}
          {marks.map((m, i) => (
            <g key={i}>
              <circle cx={toX(m.x)} cy={toY(m.y)} r={6} fill="var(--b-ink)" stroke="var(--b-work)" strokeWidth={2} />
              <text x={toX(m.x) + 10} y={toY(m.y) - 10} fill="var(--b-ink)" fontSize={13} fontWeight={600}>
                ({fmt(m.x)}, {fmt(m.y)})
              </text>
            </g>
          ))}
        </svg>
      ) : null}
      {interactive && cursor ? (
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-b-shade/45 px-2.5 py-1 font-mono text-sm text-b-ink/85 tabular-nums">
          x {fmt(Math.round(cursor.x * 100) / 100)} · y {fmt(Math.round(cursor.y * 100) / 100)}
        </div>
      ) : null}
    </div>
  )
}

const EXAMPLES = ['2x + 1', 'x^2 - 4', 'x^3 - 3x', 'A sin x + B', 'a x^2 + c', 'mx + c', '1/x', 'e^x', '(2, 3)']

/** A formula sent to the graph from outside, e.g. read from handwriting. */
export interface IncomingFormula {
  id: number
  text: string
}

/** The full graph tool: canvas plus a panel to type formulas and points. */
export function GraphTool({
  lessonGraph,
  lessonMarks,
  incoming,
  onRevolve,
}: {
  lessonGraph?: string[]
  lessonMarks?: string[]
  incoming?: IncomingFormula | null
  /** Spin a curve round the x-axis in the 3D workspace. */
  onRevolve?: (r: { label: string; fn: Fn; a: number; b: number }) => void
}) {
  const [plots, setPlots] = useState<Plot[]>(() => plotsFrom(lessonGraph))
  const [marks, setMarks] = useState<Mark[]>(() => marksFrom(lessonMarks))
  const [view, setView] = useState<View>(HOME)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [playing, setPlaying] = useState<{ plot: number; name: string } | null>(null)
  const [seen, setSeen] = useState<number | null>(() => incoming?.id ?? null)
  const [calc, setCalc] = useState<CalcState>({ plot: null, gradient: false, tangent: false, at: 1, turning: false, area: false, a: 0, b: 2 })

  function add(input: string, fromInk = false) {
    const value = input.trim().slice(0, 160)
    if (!value) return
    const point = readPoint(value)
    if (point) {
      setMarks((m) => [...m, point])
      setText('')
      setError('')
      return
    }
    const r = readFormula(value)
    if ('error' in r) {
      setError(r.error)
      return
    }
    setPlots((current) => {
      const kept = current.length >= 6 ? current.slice(1) : current
      const used = new Set(kept.map((p) => p.colour))
      const colour = PLOT_COLOURS.find((c) => !used.has(c)) ?? PLOT_COLOURS[0]
      return [...kept, plotFrom(r, colour, fromInk)]
    })
    setText('')
    setError('')
  }

  // A formula read from the teacher's handwriting: plot it once.
  if (incoming && incoming.id !== seen) {
    setSeen(incoming.id)
    add(incoming.text, true)
  }

  // Sweep a parameter back and forth so the class sees the curve change.
  useEffect(() => {
    if (!playing) return
    let frame = 0
    const began = performance.now()
    const step = (t: number) => {
      const value = Math.round(Math.sin((t - began) / 900) * 500) / 100
      setPlots((all) => all.map((p) => (p.id === playing.plot ? withParam(p, playing.name, value) : p)))
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing])

  function submit(e: FormEvent) {
    e.preventDefault()
    add(text)
  }

  // Calculus needs y as a function of x, so implicit curves sit it out.
  const calcPlots = plots.filter((p) => !p.implicit)
  const work = calculusFor(calcPlots, calc, view)

  const zoom = (f: number) => setView((v) => ({ ...v, span: Math.min(400, Math.max(2, v.span * f)) }))

  return (
    <div className="flex h-full min-h-0 gap-1 max-lg:flex-col">
      <Area
        className="flex-1"
        icon={<LineChart className="size-4" />}
        title="Graph · drag to move, pinch or scroll to zoom"
        tools={
          <>
            <IconButton label="Zoom in" onClick={() => zoom(1 / 1.4)}>
              <Plus className="size-4.5" />
            </IconButton>
            <IconButton label="Zoom out" onClick={() => zoom(1.4)}>
              <Minus className="size-4.5" />
            </IconButton>
            <IconButton label="Back to the origin" onClick={() => setView(HOME)}>
              <RotateCcw className="size-4.5" />
            </IconButton>
          </>
        }
      >
        <GraphCanvas plots={plots} marks={marks} view={view} onView={setView} interactive className="absolute inset-0" extras={work?.extras} />
      </Area>

      <Sidebar title="Graph settings">
        <Panel title="Plot">
        <form onSubmit={submit}>
          <label htmlFor="board-formula" className="sr-only">
            Plot a graph or a point
          </label>
          <div className="flex gap-2">
            <div className="flex min-w-0 flex-1 items-center rounded-md border border-b-ink/15 bg-b-shade/30 focus-within:border-b-hi">
              {/* Typing your own "=" (x² + y² = 25) replaces the "y =". */}
              {text.includes('=') ? null : (
                <span className="pl-3 font-serif text-lg italic text-b-ink/60">y =</span>
              )}
              <input
                id="board-formula"
                value={text}
                onChange={(e) => {
                  setText(e.target.value.slice(0, 160))
                  setError('')
                }}
                maxLength={160}
                autoComplete="off"
                spellCheck={false}
                placeholder="A sin x + B,  x² + y² = 25  or  (2, 3)"
                className="h-12 min-w-0 flex-1 bg-transparent px-2 text-lg text-b-ink placeholder:text-b-ink/30 focus:outline-none"
              />
            </div>
            <button type="submit" className="h-12 rounded-md bg-b-hi px-4 font-bold text-b-on-hi hover:bg-b-hi-hover">
              Plot
            </button>
          </div>
          {error ? (
            <p role="alert" className="mt-2 text-sm text-b-bad">
              {error}
            </p>
          ) : null}
        </form>
        </Panel>

        {work ? (
          <Panel title="Calculus">
            <CalculusPanel work={work} plots={calcPlots} calc={calc} setCalc={setCalc} view={view} onRevolve={onRevolve} />
          </Panel>
        ) : null}

        <Panel title="Examples">
        <div className="flex flex-wrap gap-1.5">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => add(ex)}
              className="rounded-full border border-b-ink/15 px-3 py-1 text-sm text-b-ink/75 hover:bg-b-ink/10"
            >
              {ex}
            </button>
          ))}
        </div>
        </Panel>

        <Panel title={`On the board${plots.length + marks.length ? ` · ${plots.length + marks.length}` : ''}`} grow>
        <div>
          {plots.length === 0 && marks.length === 0 ? (
            <p className="text-sm leading-relaxed text-b-ink/50">
              Type a formula like <b className="text-b-ink/80">x² − 4</b> or a point like <b className="text-b-ink/80">(2, 3)</b>.
              Use letters such as <b className="text-b-ink/80">A</b>, <b className="text-b-ink/80">m</b> or{' '}
              <b className="text-b-ink/80">c</b> to get sliders. You can also write an equation by hand in Draw.
            </p>
          ) : null}
          <ul className="flex flex-col gap-2">
            {plots.map((p) => (
              <li key={p.id} className="rounded-md bg-b-ink/[0.05] py-2 pl-3 pr-1.5">
                <div className="flex items-center gap-2.5">
                  <span className="h-1 w-6 shrink-0 rounded-full" style={{ background: p.colour }} />
                  <span className="min-w-0 flex-1 truncate font-serif text-lg italic text-b-ink">{p.label}</span>
                  {p.fromInk ? (
                    <span className="rounded-full bg-b-hi/15 px-2 py-0.5 text-[0.6875rem] font-bold text-b-hi">
                      Handwritten
                    </span>
                  ) : null}
                  <button
                    type="button"
                    aria-label={`Remove ${p.label}`}
                    onClick={() => {
                      setPlots((all) => all.filter((x) => x.id !== p.id))
                      if (playing?.plot === p.id) setPlaying(null)
                    }}
                    className="grid size-8 place-items-center rounded-lg text-b-ink/50 hover:bg-b-ink/10 hover:text-b-ink"
                  >
                    <X className="size-4" />
                  </button>
                </div>
                {p.params.length ? (
                  <div className="mt-2 flex flex-col gap-1.5 pr-1.5">
                    {p.params.map((param) => {
                      const live = playing?.plot === p.id && playing.name === param.name
                      return (
                        <div key={param.name} className="flex items-center gap-2">
                          <label htmlFor={`p${p.id}${param.name}`} className="w-5 font-serif text-lg italic text-b-ink/85">
                            {param.shown}
                          </label>
                          <input
                            id={`p${p.id}${param.name}`}
                            type="range"
                            min={-5}
                            max={5}
                            step={0.1}
                            value={param.value}
                            onChange={(e) => {
                              if (live) setPlaying(null)
                              const v = Number(e.target.value)
                              setPlots((all) => all.map((x) => (x.id === p.id ? withParam(x, param.name, v) : x)))
                            }}
                            className="h-8 min-w-0 flex-1"
                            style={{ accentColor: p.colour }}
                          />
                          <span className="w-11 text-right font-mono text-sm tabular-nums text-b-ink/80">
                            {fmt(param.value)}
                          </span>
                          <button
                            type="button"
                            aria-label={live ? `Stop moving ${param.shown}` : `Sweep ${param.shown} back and forth`}
                            aria-pressed={live}
                            onClick={() => setPlaying(live ? null : { plot: p.id, name: param.name })}
                            className={cn(
                              'grid size-8 place-items-center rounded-lg text-b-ink/60 hover:bg-b-ink/10 hover:text-b-ink',
                              live && 'bg-b-ink/10 text-b-ink',
                            )}
                          >
                            {live ? <Pause className="size-4" /> : <Play className="size-4" />}
                          </button>
                        </div>
                      )
                    })}
                    {ghostOf(p) ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (playing?.plot === p.id) setPlaying(null)
                          setPlots((all) =>
                            all.map((x) =>
                              x.id === p.id ? x.params.reduce((acc, q) => withParam(acc, q.name, q.start), x) : x,
                            ),
                          )
                        }}
                        className="flex items-center gap-1.5 self-start rounded-lg px-1.5 py-1 text-xs font-semibold text-b-ink/55 hover:text-b-ink"
                      >
                        <Undo2 className="size-3.5" /> Back to the start (dashed line)
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {marks.length ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {marks.map((m, i) => (
                <span key={i} className="rounded-full bg-b-ink/10 px-2.5 py-1 text-sm text-b-ink/80 tabular-nums">
                  ({fmt(m.x)}, {fmt(m.y)})
                </span>
              ))}
            </div>
          ) : null}
        </div>
        </Panel>

        <div className="mt-auto flex shrink-0 gap-1.5">
          {lessonGraph?.length || lessonMarks?.length ? (
            <button
              type="button"
              onClick={() => {
                setPlaying(null)
                setPlots(plotsFrom(lessonGraph))
                setMarks(marksFrom(lessonMarks))
                setView(HOME)
              }}
              className="h-11 flex-1 rounded-md border border-b-ink/15 text-sm font-semibold text-b-ink/85 hover:bg-b-ink/10"
            >
              Lesson graphs
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setPlaying(null)
              setPlots([])
              setMarks([])
            }}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md border border-b-ink/15 text-sm font-semibold text-b-ink/85 hover:bg-b-ink/10"
          >
            <Trash2 className="size-4" /> Clear graph
          </button>
        </div>
      </Sidebar>
    </div>
  )
}

/* ---------- Calculus ---------- */

interface CalcState {
  /** Which plot the calculus is about; the newest if none is chosen. */
  plot: number | null
  gradient: boolean
  tangent: boolean
  at: number
  turning: boolean
  area: boolean
  a: number
  b: number
}

interface Work {
  plot: Plot
  derivText: string
  antiText: string | null
  tangent: { x: number; y: number; m: number; c: number } | null
  turning: { x: number; y: number; kind: string }[]
  integral: { value: number; exact: boolean; Fa: number; Fb: number; abs: number } | null
  volume: number | null
  extras: CalcExtras
}

/** Everything the Calculus panel shows for the chosen plot, worked out. */
function calculusFor(plots: Plot[], calc: CalcState, view: View): Work | null {
  const plot = plots.find((p) => p.id === calc.plot) ?? plots[plots.length - 1]
  if (!plot) return null
  const trees = { d: derivative(plot.tree), F: antiderivative(plot.tree) }
  const values = Object.fromEntries(plot.params.map((p) => [p.name, p.value]))
  const names = Object.fromEntries(plot.params.map((p) => [p.name, p.shown]))
  const dfn = fnOf(trees.d, values)
  const lo = view.cx - view.span / 2
  const hi = view.cx + view.span / 2

  let tangent: Work['tangent'] = null
  if (calc.tangent) {
    const y = plot.fn(calc.at)
    const m = dfn(calc.at)
    if (Number.isFinite(y) && Number.isFinite(m)) tangent = { x: calc.at, y, m, c: y - m * calc.at }
  }
  const turning = calc.turning ? turningPoints(plot.fn, dfn, lo, hi) : []

  let integral: Work['integral'] = null
  let volume: number | null = null
  if (calc.area) {
    const { a, b } = calc
    const num = simpson(plot.fn, a, b)
    const abs = simpson((x) => Math.abs(plot.fn(x)), a, b)
    integral = { value: num, exact: false, Fa: 0, Fb: 0, abs }
    if (trees.F) {
      const F = fnOf(trees.F, values)
      const Fa = F(a)
      const Fb = F(b)
      // Trust the exact answer only where it agrees with the numbers (not across an asymptote).
      if (Number.isFinite(Fa) && Number.isFinite(Fb) && Math.abs(Fb - Fa - num) < 1e-3 * (1 + Math.abs(num))) integral = { value: Fb - Fa, exact: true, Fa, Fb, abs }
    }
    const v = Math.PI * simpson((x) => plot.fn(x) ** 2, a, b)
    volume = Number.isFinite(v) ? v : null
  }

  const r = (n: number) => fmt(Math.round(n * 100) / 100)
  const points = [
    ...turning.map((t) => ({ x: t.x, y: t.y, label: `${t.kind === 'Maximum' ? 'Max' : t.kind === 'Minimum' ? 'Min' : 'Inflection'} (${r(t.x)}, ${r(t.y)})` })),
    ...(tangent ? [{ x: tangent.x, y: tangent.y, label: `gradient ${r(tangent.m)}` }] : []),
  ]
  return {
    plot,
    derivText: showTree(trees.d, names),
    antiText: trees.F ? showTree(trees.F, names) : null,
    tangent,
    turning,
    integral,
    volume,
    extras: {
      colour: plot.colour,
      gradient: calc.gradient ? dfn : undefined,
      tangent: tangent ?? undefined,
      area: calc.area ? { fn: plot.fn, a: calc.a, b: calc.b } : undefined,
      points,
    },
  }
}

function CalcToggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'flex h-10 w-full items-center gap-2.5 rounded-md border px-3 text-left text-sm font-semibold',
        on ? 'border-b-hi bg-b-hi/10 text-b-hi' : 'border-b-ink/15 text-b-ink/75 hover:bg-b-ink/10',
      )}
    >
      <span className={cn('size-3 rounded-sm border', on ? 'border-b-hi bg-b-hi' : 'border-b-ink/40')} />
      {children}
    </button>
  )
}

function RangeRow({ label, value, min, max, onChange, colour }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; colour: string }) {
  return (
    <label className="flex items-center gap-2">
      <span className="w-14 shrink-0 font-serif text-lg italic text-b-ink/85">{label}</span>
      <input type="range" min={min} max={max} step={0.1} value={value} onChange={(e) => onChange(Number(e.target.value))} className="h-8 min-w-0 flex-1" style={{ accentColor: colour }} />
      <span className="w-12 text-right font-mono text-sm tabular-nums text-b-ink/85">{fmt(value)}</span>
    </label>
  )
}

const r3 = (n: number) => fmt(Math.round(n * 1000) / 1000)
/** "y + 2", "x − 1", or just "y" when the number is 0. */
const signed = (v: string, n: number) => (Math.abs(n) < 1e-9 ? v : `${v} ${n < 0 ? '−' : '+'} ${r3(Math.abs(n))}`)
/** y = mx + c, written tidily: y = −2, y = 3x, y = x − 1 … */
function lineEq(m: number, c: number) {
  const mx = Math.abs(m) < 1e-9 ? '' : `${Math.abs(m - 1) < 1e-9 ? '' : Math.abs(m + 1) < 1e-9 ? '−' : r3(m)}x`
  if (!mx) return `y = ${r3(c)}`
  return Math.abs(c) < 1e-9 ? `y = ${mx}` : `y = ${mx} ${c < 0 ? '−' : '+'} ${r3(Math.abs(c))}`
}

/** Lines of working, one step per line, the way it goes on the board. */
function Steps({ lines }: { lines: string[] }) {
  return (
    <div className="flex flex-col gap-1 rounded-md bg-b-shade/25 px-3 py-2 font-mono text-[0.8125rem] leading-snug text-b-hint/90">
      {lines.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </div>
  )
}

function CalculusPanel({
  work,
  plots,
  calc,
  setCalc,
  view,
  onRevolve,
}: {
  work: Work
  plots: Plot[]
  calc: CalcState
  setCalc: (f: (c: CalcState) => CalcState) => void
  view: View
  onRevolve?: (r: { label: string; fn: Fn; a: number; b: number }) => void
}) {
  const set = (patch: Partial<CalcState>) => setCalc((c) => ({ ...c, ...patch }))
  const lo = Math.floor(view.cx - view.span / 2)
  const hi = Math.ceil(view.cx + view.span / 2)
  const r = (n: number) => fmt(Math.round(n * 1000) / 1000)
  const fx = work.plot.label.replace(/^y\s*=\s*/, '')
  const { tangent: t, integral: I } = work
  return (
    <>
      {plots.length > 1 ? (
        <div className="flex flex-wrap gap-1.5">
          {plots.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === work.plot.id}
              onClick={() => set({ plot: p.id })}
              className={cn(
                'flex items-center gap-2 rounded-full border px-3 py-1 font-serif text-base italic',
                p.id === work.plot.id ? 'border-b-ink/60 text-b-ink' : 'border-b-ink/15 text-b-ink/60 hover:bg-b-ink/10',
              )}
            >
              <span className="h-1 w-4 rounded-full" style={{ background: p.colour }} />
              {p.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="rounded-md bg-b-shade/25 px-3 py-2">
        <p className="font-serif text-lg italic text-b-ink">{work.plot.label}</p>
        <p className="mt-1.5 text-xs font-semibold uppercase tracking-wide text-b-ink/45">Differentiate</p>
        <p className="font-serif text-xl italic text-b-hint">dy/dx = {work.derivText}</p>
        {work.antiText ? (
          <>
            <p className="mt-1.5 text-xs font-semibold uppercase tracking-wide text-b-ink/45">Integrate</p>
            <p className="font-serif text-xl italic text-b-hint">∫ y dx = {work.antiText} + C</p>
          </>
        ) : null}
      </div>

      <CalcToggle on={calc.gradient} onClick={() => set({ gradient: !calc.gradient })}>
        Draw the gradient curve dy/dx (dashed)
      </CalcToggle>

      <CalcToggle on={calc.tangent} onClick={() => set({ tangent: !calc.tangent })}>
        Tangent at a point
      </CalcToggle>
      {calc.tangent ? (
        <>
          <RangeRow label="at x =" value={calc.at} min={lo} max={hi} onChange={(v) => set({ at: v })} colour={work.plot.colour} />
          {t ? (
            <Steps
              lines={[
                `At x = ${r(t.x)}, y = ${r(t.y)}`,
                `Gradient m = dy/dx at ${r(t.x)} = ${r(t.m)}`,
                `${signed('y', -t.y)} = ${r(t.m)}(${signed('x', -t.x)})`,
                `Tangent: ${lineEq(t.m, t.c)}`,
                Math.abs(t.m) > 1e-9 ? `Normal: gradient −1/m = ${r(-1 / t.m)}` : 'The tangent is flat: a turning point',
              ]}
            />
          ) : (
            <p className="text-sm text-b-ink/55">The curve has no gradient there.</p>
          )}
        </>
      ) : null}

      <CalcToggle on={calc.turning} onClick={() => set({ turning: !calc.turning })}>
        Turning points (dy/dx = 0)
      </CalcToggle>
      {calc.turning ? (
        work.turning.length ? (
          <Steps
            lines={work.turning.map(
              (p) =>
                `${p.kind} at (${r(p.x)}, ${r(p.y)}): dy/dx = 0, ${p.kind === 'Maximum' ? 'changes + to −' : p.kind === 'Minimum' ? 'changes − to +' : 'same sign both sides'}`,
            )}
          />
        ) : (
          <p className="text-sm text-b-ink/55">No turning points on screen. Move or zoom the graph to look further.</p>
        )
      ) : null}

      <CalcToggle on={calc.area} onClick={() => set({ area: !calc.area })}>
        Area under the curve (integrate)
      </CalcToggle>
      {calc.area && I ? (
        <>
          <RangeRow label="from a" value={calc.a} min={lo} max={hi} onChange={(v) => set({ a: v })} colour={work.plot.colour} />
          <RangeRow label="to b" value={calc.b} min={lo} max={hi} onChange={(v) => set({ b: v })} colour={work.plot.colour} />
          <Steps
            lines={[
              `∫ from ${r(calc.a)} to ${r(calc.b)} of (${fx}) dx`,
              ...(I.exact
                ? [`= [${work.antiText}] from ${r(calc.a)} to ${r(calc.b)}`, `= F(${r(calc.b)}) − F(${r(calc.a)}) = ${r(I.Fb)} − (${r(I.Fa)})`, `= ${r(I.value)}`]
                : [`≈ ${r(I.value)} by Simpson's rule, 400 strips`]),
              ...(Math.abs(I.abs - Math.abs(I.value)) > 1e-6 * (1 + I.abs)
                ? [`Part of it is below the x-axis, which counts as negative. Counting it all as area: ${r(I.abs)} square units`]
                : []),
            ]}
          />
          {work.volume !== null ? (
            <div className="flex flex-col gap-2 rounded-md border border-b-ink/10 p-3">
              <p className="text-sm text-b-ink/70">
                Spin it round the x-axis: volume <b className="font-serif text-base italic text-b-ink">V = π ∫ y² dx</b> ={' '}
                <b className="text-b-ink">{r(work.volume)}</b> cubic units
              </p>
              {onRevolve ? (
                <button
                  type="button"
                  onClick={() => onRevolve({ label: work.plot.label, fn: work.plot.fn, a: Math.min(calc.a, calc.b), b: Math.max(calc.a, calc.b) })}
                  className="flex h-11 items-center justify-center gap-2 rounded-md bg-b-hi font-bold text-b-on-hi hover:bg-b-hi-hover"
                >
                  <Box className="size-4.5" /> Spin it round the x-axis in 3D
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </>
  )
}

export function ToolIcon({
  label,
  onClick,
  active,
  children,
}: {
  label: string
  onClick: () => void
  active?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'grid size-11 place-items-center rounded-md border border-b-ink/10 bg-b-side/90 text-b-ink/80 backdrop-blur hover:bg-b-ink/15 hover:text-b-ink',
        active && 'border-b-hi bg-b-hi/15 text-b-hi',
      )}
    >
      {children}
    </button>
  )
}
