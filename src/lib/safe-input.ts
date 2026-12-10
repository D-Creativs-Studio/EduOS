// Checks for what people type into search boxes and the AI chat.
//
// EduOS has no SQL database: searches filter lists already in the browser,
// and React shows everything as text, never as code. These checks are a
// second line: they strip invisible characters and turn away text that is
// plainly an attack (SQL injection, script injection, path tricks), while
// still allowing everyday names such as O'Brien or "Select school".

/** Control and invisible formatting characters (but not newlines or tabs). */
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁠-⁤﻿]/g

/** Removes invisible characters and trims to `max` characters. */
export function cleanInput(text: string, max: number) {
  return text.replace(INVISIBLE, '').slice(0, max)
}

const ATTACKS: RegExp[] = [
  // SQL injection
  /'\s*(or|and)\s+['"]?\w*['"]?\s*=\s*['"]?\w*/i, // ' OR '1'='1
  /\bunion\s+(all\s+)?select\b/i,
  /;\s*(drop|delete|truncate|alter|insert|update|create|exec(ute)?)\s/i,
  /\b(drop|truncate)\s+(table|database)\b/i,
  /\binformation_schema\b|\bsleep\s*\(\s*\d+\s*\)|\bbenchmark\s*\(|\bwaitfor\s+delay\b|\bxp_cmdshell\b/i,
  /(--|#)\s*$|\/\*.*\*\//, // comment tricks to cut a query short
  // Script and HTML injection
  /<\s*\/?\s*(script|iframe|object|embed|svg|img|link|meta|style|base|form)\b/i,
  /\bjavascript\s*:|\bvbscript\s*:|\bdata\s*:\s*text\/html/i,
  /\bon[a-z]+\s*=\s*['"]?/i, // onerror=, onload=
  // Template and command injection, path traversal
  /\$\{[^}]*\}|\{\{[^}]*\}\}|<%.*%>/,
  /(\.\.[/\\]){2,}|%2e%2e(%2f|%5c)/i,
  /[;&|`]\s*(rm|curl|wget|bash|sh|powershell|cmd)\b/i,
]

/** True when the text looks like an attack rather than something a person would search for. */
export function looksLikeAttack(text: string) {
  return ATTACKS.some((pattern) => pattern.test(text))
}

/** Shown when a search is turned away. */
export const BLOCKED_SEARCH = 'That search has characters EduOS doesn’t accept. Try a name, class or number.'
