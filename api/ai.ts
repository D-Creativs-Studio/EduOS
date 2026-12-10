// EduOS AI: answers the admin's free-form questions with Gemini.
//
// Runs on the server only (a Vercel function at /api/ai, and the Vite dev
// server locally), so the API key never reaches the browser. Set it as the
// GEMINI_API_KEY environment variable: in Vercel under Project → Settings →
// Environment Variables, and locally in .env.local (ignored by git).

const DEFAULT_MODEL = 'gemini-3.5-flash-lite'

// Keep requests small: this endpoint is public, and the free tier is limited.
const MAX_QUESTION = 1_000
const MAX_CONTEXT = 4_000
const MAX_TURNS = 10
const MAX_TURN_TEXT = 1_500

const SYSTEM = `You are EduOS AI, the assistant inside EduOS, a school management system for Nigerian private schools (students, staff, classes, attendance, results, fees, parent messages and no-code workflows).

You are talking to a school administrator (usually the proprietor or principal). Be warm, brief and practical: two to five short sentences, or a short list of lines starting with "• ". Write plain text only: no markdown, no asterisks, no headings, no tables. Use Nigerian school terms (JSS1–SS3, first/second/third term, CA and exam, bursar, PTA) and naira (₦).

Use the "School context" for facts about this school. If something isn't in it, say you can't see it rather than guessing, and point to the EduOS page where they can check it (Students, Staff, Classes, Attendance, Results, Fees, Workflows, Approvals, Messages, Audit log, School). You cannot change data yourself. Never invent names, numbers, balances or dates.`

interface Turn {
  role: 'user' | 'model'
  text: string
}

interface AskBody {
  question?: unknown
  context?: unknown
  history?: unknown
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })

const clip = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : ''

function readHistory(value: unknown): Turn[] {
  if (!Array.isArray(value)) return []
  return value
    .slice(-MAX_TURNS)
    .map((t: { role?: unknown; text?: unknown }) => ({
      role: t?.role === 'model' ? ('model' as const) : ('user' as const),
      text: clip(t?.text, MAX_TURN_TEXT),
    }))
    .filter((t) => t.text)
}

export async function POST(request: Request): Promise<Response> {
  const key = process.env.GEMINI_API_KEY
  if (!key) return json({ error: 'not-configured' }, 503)

  let body: AskBody
  try {
    body = (await request.json()) as AskBody
  } catch {
    return json({ error: 'bad-request' }, 400)
  }
  const question = clip(body.question, MAX_QUESTION)
  if (!question) return json({ error: 'bad-request' }, 400)
  const context = clip(body.context, MAX_CONTEXT)
  const history = readHistory(body.history)

  // Gemini wants turns to alternate and start with the user.
  const turns: Turn[] = []
  for (const t of history) {
    if (!turns.length && t.role !== 'user') continue
    if (turns.length && turns[turns.length - 1].role === t.role) turns[turns.length - 1] = t
    else turns.push(t)
  }
  if (turns.length && turns[turns.length - 1].role === 'user') turns.pop()

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: context ? `${SYSTEM}\n\nSchool context:\n${context}` : SYSTEM }],
        },
        contents: [
          ...turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
          { role: 'user', parts: [{ text: question }] },
        ],
        generationConfig: { maxOutputTokens: 600, temperature: 0.4 },
      }),
    },
  ).catch(() => null)

  if (!res) return json({ error: 'unreachable' }, 502)
  if (res.status === 429) return json({ error: 'rate-limited' }, 429)
  if (!res.ok) {
    // Logged on the server only; the browser gets a short code.
    console.error('Gemini error', res.status, (await res.text()).slice(0, 500))
    return json({ error: 'upstream' }, 502)
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[]
  }
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .trim()
  if (!text) return json({ error: 'empty' }, 502)
  return json({ text })
}
