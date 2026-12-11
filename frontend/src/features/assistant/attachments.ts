import type { Reply } from './engine'

/** What the assistant accepts: images, PDFs and spreadsheets (CSV, Excel). */
export type AttachmentKind = 'image' | 'pdf' | 'csv' | 'xlsx'

export interface Attachment {
  id: number
  name: string
  size: number
  kind: AttachmentKind
  /** Object URL, for image previews. */
  url?: string
  /** CSV only: what was read from it. */
  table?: { rows: number; columns: string[] }
  /** The file itself, so EduOS AI can read it when the message is sent. */
  file?: File
}

/** What each attach button lets the file picker show. */
export const PICKERS = {
  image: 'image/png,image/jpeg,image/webp,image/gif',
  pdf: 'application/pdf,.pdf',
  sheet: '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv,.csv',
} as const
export type Picker = keyof typeof PICKERS
export const ACCEPT = Object.values(PICKERS).join(',')
export const MAX_FILES = 5
export const MAX_BYTES = 10 * 1024 * 1024

export const KIND_LABEL: Record<AttachmentKind, string> = {
  image: 'Image',
  pdf: 'PDF',
  csv: 'CSV',
  xlsx: 'Excel',
}

export function kindOf(file: File): AttachmentKind | null {
  const name = file.name.toLowerCase()
  if (/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) return 'image'
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf'
  if (file.type === 'text/csv' || name.endsWith('.csv')) return 'csv'
  if (name.endsWith('.xlsx')) return 'xlsx'
  return null
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Splits one CSV line, honouring quoted fields. */
function splitCsvLine(line: string) {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      out.push(cur.trim())
      cur = ''
    } else cur += c
  }
  out.push(cur.trim())
  return out
}

async function readCsv(file: File) {
  const text = await file.text()
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return { rows: 0, columns: [] }
  return { rows: lines.length - 1, columns: splitCsvLine(lines[0]).filter(Boolean) }
}

let nextId = 1

/**
 * Checks and prepares picked files. Returns the ones that can be attached
 * and a plain-English note about any that were turned away.
 */
export async function prepare(files: File[], already: number) {
  const ok: Attachment[] = []
  const refused: string[] = []
  for (const file of files) {
    const kind = kindOf(file)
    if (!kind) {
      refused.push(`${file.name} isn’t an image, PDF, CSV or Excel file`)
      continue
    }
    if (file.size > MAX_BYTES) {
      refused.push(`${file.name} is over 10 MB`)
      continue
    }
    if (already + ok.length >= MAX_FILES) {
      refused.push(`only ${MAX_FILES} files can go in one message`)
      break
    }
    ok.push({
      id: nextId++,
      name: file.name,
      size: file.size,
      kind,
      url: kind === 'image' ? URL.createObjectURL(file) : undefined,
      table: kind === 'csv' ? await readCsv(file).catch(() => undefined) : undefined,
      file,
    })
  }
  return { ok, error: refused.length ? `Couldn’t attach: ${refused.join('; ')}.` : null }
}

/** What the assistant says about the files it was sent. */
export function attachmentReply(files: Attachment[]): Reply {
  const csv = files.filter((f) => f.table)
  const others = files.filter((f) => !f.table)
  const parts: string[] = []
  if (csv.length) parts.push(`I read ${csv.length === 1 ? 'your CSV' : `${csv.length} CSV files`}.`)
  if (others.length)
    parts.push(
      `In this preview I can see ${others.length === 1 ? 'the file' : 'those files'} but can’t read inside images, PDFs or Excel files yet. Save a spreadsheet as CSV and I’ll read it.`,
    )
  return {
    text: parts.join(' '),
    items: files.map((f) => ({
      title: f.name,
      sub: f.table
        ? `${f.table.rows} row${f.table.rows === 1 ? '' : 's'}${f.table.columns.length ? ` · columns: ${f.table.columns.slice(0, 6).join(', ')}${f.table.columns.length > 6 ? '…' : ''}` : ''}`
        : `${KIND_LABEL[f.kind]} · ${formatSize(f.size)}`,
    })),
  }
}

/* ---------- Sending files to EduOS AI ---------- */

/** One request to the server must stay under Vercel's 4.5 MB limit. */
export const AI_MAX_BYTES = 3 * 1024 * 1024
const CSV_MAX_CHARS = 30_000

/** A file as EduOS AI receives it: inline data, or the text of a CSV. */
export interface AiFile {
  name: string
  mimeType: string
  /** Base64, for images and PDFs. */
  data?: string
  /** CSV contents. */
  text?: string
}

function toBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

/**
 * The attachments EduOS AI can read (images, PDFs, CSV), ready to send.
 * Excel isn't readable by the model; it's left out. Returns null when the
 * files are too big to send in one request.
 */
export async function forAi(files: Attachment[]): Promise<AiFile[] | null> {
  const readable = files.filter((f) => f.file && f.kind !== 'xlsx')
  const bytes = readable.reduce((n, f) => n + (f.kind === 'csv' ? 0 : f.size), 0)
  if (bytes > AI_MAX_BYTES) return null
  const out: AiFile[] = []
  for (const f of readable) {
    const file = f.file!
    if (f.kind === 'csv') {
      out.push({ name: f.name, mimeType: 'text/csv', text: (await file.text()).slice(0, CSV_MAX_CHARS) })
    } else {
      out.push({
        name: f.name,
        mimeType: f.kind === 'pdf' ? 'application/pdf' : file.type,
        data: await toBase64(file),
      })
    }
  }
  return out
}
