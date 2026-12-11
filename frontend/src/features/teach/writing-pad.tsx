// The teacher's writing pad: write on the tablet, and it appears on the
// classroom board as you write, like chalk on a blackboard.
import { Eraser, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { cn } from '@/lib/utils'
import { INK_COLOURS, INK_WIDTHS, inkPath } from '@/features/board/ink'
import type { Pt } from '@/features/board/shapes'

export interface PadStroke {
  id: string
  pts: [number, number][]
  colour: string
  width: number
  done: boolean
}

let seq = 0

export function WritingPad({ onStroke, onClear }: { onStroke: (s: PadStroke) => void; onClear: () => void }) {
  const [strokes, setStrokes] = useState<{ pts: Pt[]; colour: string; width: number }[]>([])
  const [draft, setDraft] = useState<Pt[] | null>(null)
  const [colour, setColour] = useState(INK_COLOURS[0])
  const [width, setWidth] = useState(INK_WIDTHS[1])
  const pts = useRef<Pt[]>([])
  const norm = useRef<[number, number][]>([])
  const id = useRef('')
  const lastSent = useRef(0)

  function at(e: ReactPointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - box.left
    const y = e.clientY - box.top
    return { p: { x: Math.round(x), y: Math.round(y) }, n: [x / box.width, y / box.height] as [number, number] }
  }

  function send(done: boolean) {
    onStroke({ id: id.current, pts: norm.current.map(([x, y]) => [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000]), colour, width, done })
    lastSent.current = performance.now()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {INK_COLOURS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Ink colour ${c}`}
            aria-pressed={colour === c}
            onClick={() => setColour(c)}
            className={cn('size-8 rounded-full border-2 border-line', colour === c && 'ring-4 ring-brand-btn/30')}
            style={{ background: c === '#f8fafc' ? '#1f2937' : c }}
          />
        ))}
        <span className="mx-1 h-6 w-px bg-line" />
        {INK_WIDTHS.map((w) => (
          <button
            key={w}
            type="button"
            aria-label={`Line ${w}px`}
            aria-pressed={width === w}
            onClick={() => setWidth(w)}
            className={cn('grid size-9 place-items-center rounded-lg text-ink hover:bg-canvas', width === w && 'bg-brand-soft')}
          >
            <span className="rounded-full bg-current" style={{ width: w / 1.5 + 3, height: w / 1.5 + 3 }} />
          </button>
        ))}
        <button
          type="button"
          onClick={() => setStrokes((s) => s.slice(0, -1))}
          disabled={!strokes.length}
          className="ml-auto flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-ink-soft hover:bg-canvas disabled:opacity-40"
          title="Clears your pad only; the board keeps what was written"
        >
          <Eraser className="size-4" /> Clear my pad
        </button>
        <button
          type="button"
          onClick={() => {
            setStrokes([])
            onClear()
          }}
          className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-danger hover:bg-danger/10"
        >
          <Trash2 className="size-4" /> Clear the board page
        </button>
      </div>
      <svg
        className="aspect-video w-full touch-none rounded-xl border border-line bg-[#0e1d17]"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const { p, n } = at(e)
          id.current = `s${Date.now().toString(36)}${seq++}`
          pts.current = [p]
          norm.current = [n]
          setDraft(pts.current)
          send(false)
        }}
        onPointerMove={(e) => {
          if (!id.current) return
          const { p, n } = at(e)
          pts.current = [...pts.current, p]
          norm.current = [...norm.current, n]
          setDraft(pts.current)
          // About 20 updates a second is smooth on the board.
          if (performance.now() - lastSent.current > 50) send(false)
        }}
        onPointerUp={() => {
          if (!id.current) return
          send(true)
          setStrokes((s) => [...s, { pts: pts.current, colour, width }])
          setDraft(null)
          id.current = ''
        }}
        onPointerCancel={() => {
          if (id.current) send(true)
          setDraft(null)
          id.current = ''
        }}
        role="img"
        aria-label="Writing pad: what you write here appears on the board"
      >
        {strokes.map((s, i) => (
          <path key={i} d={inkPath(s.pts)} fill="none" stroke={s.colour} strokeWidth={s.width / 1.5} strokeLinecap="round" strokeLinejoin="round" />
        ))}
        {draft ? <path d={inkPath(draft)} fill="none" stroke={colour} strokeWidth={width / 1.5} strokeLinecap="round" strokeLinejoin="round" /> : null}
      </svg>
      <p className="text-sm text-muted">
        Write or draw here and it appears on the board as you write. Shape magic on the board neatens shapes.
      </p>
    </div>
  )
}
