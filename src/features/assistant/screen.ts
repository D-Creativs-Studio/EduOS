import { findNavItem, shellTitle } from '@/lib/nav'

/**
 * What the admin can see right now, read from the page itself (never from the
 * AI panel). Taken when a message is sent, so "what does this error mean?"
 * is answered about the screen they are looking at.
 */
export interface ScreenSnapshot {
  path: string
  /** Page name, e.g. "Fees" or "JSS1 A". */
  page: string
  /** Title of an open dialog, if one is showing. */
  dialog?: string
  /** Form fields marked wrong, with the message shown under each. */
  fieldErrors: { field: string; message: string }[]
  /** Other error messages on screen. */
  alerts: string[]
  /** Warnings and notices (e.g. "6 new admissions aren't in a class"). */
  notices: string[]
}

const clean = (s: string | null | undefined, max = 180) => {
  const t = (s ?? '').replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

const visible = (el: Element) => {
  const h = el as HTMLElement
  return h.getClientRects().length > 0 && getComputedStyle(h).visibility !== 'hidden'
}

const outsidePanel = (el: Element) => !el.closest('.ai-panel')

function labelFor(el: HTMLElement) {
  const input = el as HTMLInputElement
  const byLabel = input.labels?.[0]?.textContent
  const byAria = el.getAttribute('aria-label')
  const byRef = el
    .getAttribute('aria-labelledby')
    ?.split(/\s+/)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
  return clean(byLabel || byAria || byRef || el.getAttribute('placeholder') || 'A field', 60)
    .replace(/\s*\(optional\)\s*$/i, '')
}

function messageFor(el: HTMLElement) {
  return clean(
    el
      .getAttribute('aria-describedby')
      ?.split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' '),
  )
}

export function readScreen(): ScreenSnapshot {
  const path = window.location.pathname
  const dialogEl = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].find(
    (d) => outsidePanel(d) && visible(d),
  ) as HTMLElement | undefined
  const scope: ParentNode = dialogEl ?? document.getElementById('main') ?? document.body

  const dialog = dialogEl
    ? clean(
        (dialogEl.getAttribute('aria-labelledby') &&
          document.getElementById(dialogEl.getAttribute('aria-labelledby')!)?.textContent) ||
          dialogEl.querySelector('h2, h1')?.textContent ||
          dialogEl.getAttribute('aria-label'),
        80,
      ) || 'a dialog'
    : undefined

  const used = new Set<string>()
  const fieldErrors = [...scope.querySelectorAll<HTMLElement>('[aria-invalid="true"]')]
    .filter((el) => outsidePanel(el))
    .map((el) => {
      const message = messageFor(el)
      used.add(message)
      return { field: labelFor(el), message: message || 'Marked as needing attention' }
    })

  const alerts = [...scope.querySelectorAll('[role="alert"]')]
    .filter((el) => outsidePanel(el) && visible(el))
    .map((el) => clean(el.textContent))
    .filter((t) => t && !used.has(t))

  const notices = [...scope.querySelectorAll('.bg-warning-soft, .bg-danger-soft')]
    .filter((el) => outsidePanel(el) && visible(el) && clean(el.textContent).length > 12)
    .map((el) => clean(el.textContent))
    .slice(0, 3)

  const heading = document.querySelector('#main h1')
  const page =
    shellTitle(path) ??
    (heading && visible(heading) ? clean(heading.textContent, 60) : '') ??
    findNavItem(path).label

  return {
    path,
    page: page || findNavItem(path).label,
    dialog,
    fieldErrors,
    alerts: [...new Set(alerts)],
    notices: [...new Set(notices)],
  }
}
