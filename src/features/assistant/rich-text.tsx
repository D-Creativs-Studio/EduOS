import type { ReactNode } from 'react'

/**
 * Light formatting for assistant replies: paragraphs, bullet and numbered
 * lists, and **bold**. Built from React elements (never raw HTML), so a
 * reply can't inject markup into the page.
 */

type Block =
  | { kind: 'p'; lines: string[] }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }

const BULLET = /^\s*(?:[-*•])\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/

/** Puts bullets a model ran into one line ("… • one • two") on lines of their own. */
function splitInlineBullets(text: string) {
  return text.replace(/\s+•\s+/g, '\n• ')
}

function parse(text: string): Block[] {
  const blocks: Block[] = []
  for (const raw of splitInlineBullets(text.replace(/\r\n?/g, '\n')).split('\n')) {
    const line = raw.trimEnd()
    const last = blocks[blocks.length - 1]
    const bullet = BULLET.exec(line)
    const numbered = !bullet && NUMBERED.exec(line)
    if (!line.trim()) {
      // A blank line ends the current block.
      if (last && (last.kind !== 'p' || last.lines.length)) blocks.push({ kind: 'p', lines: [] })
    } else if (bullet) {
      if (last?.kind === 'ul') last.items.push(bullet[1])
      else blocks.push({ kind: 'ul', items: [bullet[1]] })
    } else if (numbered) {
      if (last?.kind === 'ol') last.items.push(numbered[1])
      else blocks.push({ kind: 'ol', items: [numbered[1]] })
    } else if (last?.kind === 'p') {
      last.lines.push(line.trim())
    } else {
      blocks.push({ kind: 'p', lines: [line.trim()] })
    }
  }
  return blocks.filter((b) => (b.kind === 'p' ? b.lines.length : b.items.length))
}

/** **bold** inside a line. Headings like "## Fees" show as bold text. */
function inline(text: string): ReactNode[] {
  const clean = text.replace(/^#{1,6}\s+/, '')
  return clean.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={i} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part.replace(/(^|\s)\*([^*\s][^*]*)\*(?=\s|$)/g, '$1$2')
    ),
  )
}

export function RichText({ text }: { text: string }) {
  const blocks = parse(text)
  return (
    <div className="flex flex-col gap-2.5">
      {blocks.map((b, i) =>
        b.kind === 'p' ? (
          <p key={i}>
            {b.lines.map((line, j) => (
              <span key={j}>
                {j ? <br /> : null}
                {inline(line)}
              </span>
            ))}
          </p>
        ) : b.kind === 'ul' ? (
          <ul key={i} className="flex flex-col gap-1.5 pl-1">
            {b.items.map((item, j) => (
              <li key={j} className="flex gap-2.5">
                <span aria-hidden="true" className="mt-[0.6rem] size-1.5 shrink-0 rounded-full bg-brand-btn" />
                <span className="min-w-0">{inline(item)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <ol key={i} className="flex flex-col gap-1.5 pl-1">
            {b.items.map((item, j) => (
              <li key={j} className="flex gap-2.5">
                <span aria-hidden="true" className="w-4 shrink-0 font-semibold tabular-nums text-brand-btn">
                  {j + 1}.
                </span>
                <span className="min-w-0">{inline(item)}</span>
              </li>
            ))}
          </ol>
        ),
      )}
    </div>
  )
}
