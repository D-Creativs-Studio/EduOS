// How a teacher's tablet (EduOS → Teaching) talks to the classroom board
// (BoardOS). In this demo both run in the same browser and talk over a
// BroadcastChannel; a real school would use a small relay server instead.

export type BoardTool = 'lesson' | 'draw' | 'graph' | 'solid' | 'tutor' | 'quiz'

export const BOARD_TOOLS: BoardTool[] = ['lesson', 'draw', 'graph', 'solid', 'tutor', 'quiz']

export interface BoardTimer {
  /** When the countdown ends (ms since epoch). */
  endsAt: number
  /** Length in seconds, for the progress ring. */
  total: number
}

/** What the remote can see and change on the board. */
export interface BoardState {
  lessonId: string | null
  slide: number
  reveal: boolean
  tool: BoardTool
  timer: BoardTimer | null
}

export const START_STATE: BoardState = {
  lessonId: null,
  slide: 0,
  reveal: false,
  tool: 'lesson',
  timer: null,
}

export type RemoteMessage =
  | { type: 'hello'; code: string; teacher: string; lessonId: string }
  | { type: 'set'; code: string; patch: Partial<BoardState> }
  | { type: 'pick'; code: string; names: string[]; chosen: string }
  | { type: 'clear'; code: string }
  | { type: 'bye'; code: string }
  /** Handwriting from the tablet's pad, 0–1 across a 16:9 area. */
  | { type: 'ink'; code: string; id: string; pts: [number, number][]; colour: string; width: number; done: boolean }

export type BoardMessage =
  | { type: 'paired'; code: string; state: BoardState }
  | { type: 'state'; code: string; state: BoardState }
  | { type: 'closed'; code: string }

export const CHANNEL = 'eduos-boardos'

/** A random six-digit pairing code. */
export function newCode() {
  const n = new Uint32Array(1)
  crypto.getRandomValues(n)
  return String(100000 + (n[0] % 900000))
}

export function openChannel<T>(onMessage: (msg: T) => void) {
  if (typeof BroadcastChannel === 'undefined') return null
  const ch = new BroadcastChannel(CHANNEL)
  ch.onmessage = (e: MessageEvent) => {
    const data = e.data as unknown
    // Only trust well-formed messages that carry a six-digit code.
    if (!data || typeof data !== 'object') return
    const { type, code } = data as { type?: unknown; code?: unknown }
    if (typeof type !== 'string' || typeof code !== 'string' || !/^\d{6}$/.test(code)) return
    onMessage(data as T)
  }
  return ch
}

/** Keep only the fields a remote may change, with sane values. */
export function cleanPatch(patch: Partial<BoardState>, slides: number): Partial<BoardState> {
  const out: Partial<BoardState> = {}
  if (typeof patch.slide === 'number' && Number.isInteger(patch.slide)) {
    out.slide = Math.max(0, Math.min(slides - 1, patch.slide))
  }
  if (typeof patch.reveal === 'boolean') out.reveal = patch.reveal
  if (typeof patch.tool === 'string' && BOARD_TOOLS.includes(patch.tool)) out.tool = patch.tool
  if (patch.timer === null) out.timer = null
  else if (
    patch.timer &&
    typeof patch.timer.endsAt === 'number' &&
    typeof patch.timer.total === 'number' &&
    patch.timer.total > 0 &&
    patch.timer.total <= 3600
  ) {
    out.timer = { endsAt: patch.timer.endsAt, total: patch.timer.total }
  }
  return out
}

const INK_OK = new Set(['#f8fafc', '#facc15', '#38bdf8', '#f472b6', '#4ade80'])

/** A tablet stroke, checked: sane points, a known colour and width. */
export function cleanInk(msg: Extract<RemoteMessage, { type: 'ink' }>) {
  if (typeof msg.id !== 'string' || !/^[a-z0-9-]{1,40}$/i.test(msg.id)) return null
  if (!Array.isArray(msg.pts) || msg.pts.length > 4000) return null
  const pts: [number, number][] = []
  for (const p of msg.pts) {
    if (!Array.isArray(p) || typeof p[0] !== 'number' || typeof p[1] !== 'number') return null
    pts.push([Math.min(1, Math.max(0, p[0])), Math.min(1, Math.max(0, p[1]))])
  }
  return {
    type: 'ink' as const,
    id: msg.id,
    pts,
    colour: INK_OK.has(msg.colour) ? msg.colour : '#f8fafc',
    width: [4, 8, 14].includes(msg.width) ? msg.width : 8,
    done: msg.done === true,
  }
}
