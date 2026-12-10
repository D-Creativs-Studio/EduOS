/**
 * School and staff IDs.
 *
 * Every school gets a School ID when it signs up, e.g. EDU-7K3Q9P. The six
 * characters after EDU- are the school's code: five random characters and a
 * check character, so a mistyped ID is caught instead of matching another
 * school. Staff IDs carry the same code, e.g. 7K3Q9P-STF-035, so a staff ID
 * on its own says which school the person belongs to.
 *
 * In the preview the ID is made in the browser. With a server, the server
 * would issue it and refuse duplicates.
 */

/** No 0/O, 1/I/L: easy to read out over the phone. */
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const BASE = ALPHABET.length

function checkChar(body: string) {
  let sum = 0
  for (let i = 0; i < body.length; i++) {
    sum += ALPHABET.indexOf(body[i]) * (i + 2)
  }
  return ALPHABET[sum % BASE]
}

export function makeSchoolId() {
  const bytes = new Uint8Array(5)
  crypto.getRandomValues(bytes)
  const body = Array.from(bytes, (b) => ALPHABET[b % BASE]).join('')
  return `EDU-${body}${checkChar(body)}`
}

export function isSchoolId(id: unknown): id is string {
  if (typeof id !== 'string') return false
  const match = /^EDU-([2-9A-HJKMNP-Z]{5})([2-9A-HJKMNP-Z])$/.exec(id)
  return Boolean(match && checkChar(match[1]) === match[2])
}

/** The six-character code inside a School ID: EDU-7K3Q9P → 7K3Q9P. */
export function schoolCode(schoolId: string) {
  return schoolId.replace(/^EDU-/, '')
}

export function formatStaffId(code: string, n: number) {
  return `${code}-STF-${String(n).padStart(3, '0')}`
}

/** The running number at the end of any staff ID, old or new format. */
export function staffNumber(staffId: string | undefined) {
  const n = Number(staffId?.split(/[-/]/).pop())
  return Number.isFinite(n) && n > 0 ? n : null
}
