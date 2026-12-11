// Reads a formula in x, as a teacher would type it on the board, and turns
// it into a function: "2x + 1", "x^2 - 4", "3(x - 1)", "sin(x)", "1/x",
// "√x", "y = x² - 2x". Parsed here, never run as code.
//
// Single letters other than x and e are parameters, so "y = A sin x + B" or
// "y = mx + c" can be tuned live with sliders.
//
// Equations that mix x and y, like "x² + y² = 25" or "y = x² + y³", are
// implicit curves: they are drawn wherever left − right = 0 (see
// implicit.ts). Inside the tree, y is a parameter the graph fills in point
// by point, so the calculus code needs no changes.

export type Fn = (x: number) => number
/** An implicit equation as a function of both x and y; its curve is where it's 0. */
export type Fn2 = (x: number, y: number) => number
/** A compiled formula: x plus the current parameter values. */
type Raw = (x: number, p: Record<string, number>) => number

/** Letters that can be parameters (lowercase; "A" and "a" are the same). */
const PARAM_LETTERS = 'abcdhkmnpqrstuvw'

export type Node =
  | { k: 'num'; v: number }
  | { k: 'x' }
  | { k: 'param'; name: string }
  | { k: 'neg'; a: Node }
  | { k: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { k: 'call'; f: string; a: Node }

export const FUNCS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: Math.sqrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
}

type Token = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string }

/** The y in an implicit equation; filled in by the graph, never a slider. */
const Y = 'y'

function tokenize(src: string, allowY = false): Token[] {
  const s = src
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/√/g, 'sqrt')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–]/g, '-')
    .replace(/π/g, 'pi')
    .toLowerCase()
  const out: Token[] = []
  let i = 0
  while (i < s.length) {
    const c = s[i]
    if (/\s/.test(c)) {
      i++
    } else if (/[0-9.]/.test(c)) {
      const m = /^\d*\.?\d+(e[+-]?\d+)?|^\d+\.?/.exec(s.slice(i))!
      out.push({ t: 'num', v: Number(m[0]) })
      i += m[0].length
    } else if (/[a-z]/.test(c)) {
      const m = /^[a-z]+/.exec(s.slice(i))![0]
      // Split runs like "xsin" or "pix" into known words and x's.
      let rest = m
      while (rest) {
        const word = Object.keys(FUNCS).concat('pi').find((w) => rest.startsWith(w))
        if (word) {
          out.push({ t: 'id', v: word })
          rest = rest.slice(word.length)
        } else if (rest[0] === 'x' || rest[0] === 'e' || PARAM_LETTERS.includes(rest[0]) || (allowY && rest[0] === Y)) {
          out.push({ t: 'id', v: rest[0] })
          rest = rest.slice(1)
        } else {
          throw new Error(`I don’t know “${m}”. Use x, y, numbers, letters like a or m, + − × ÷ ^ and sin, cos, tan, sqrt, abs.`)
        }
      }
      i += m.length
    } else if ('+-*/^()'.includes(c)) {
      out.push({ t: 'op', v: c })
      i++
    } else {
      throw new Error(`“${c}” can’t be used in a graph.`)
    }
  }
  return out
}

function parse(tokens: Token[]): Node {
  let pos = 0
  const peek = () => tokens[pos]
  const isOp = (v: string) => peek()?.t === 'op' && peek().v === v

  function expr(): Node {
    let node = term()
    while (isOp('+') || isOp('-')) {
      const op = (tokens[pos++] as { v: '+' | '-' }).v
      node = { k: 'bin', op, a: node, b: term() }
    }
    return node
  }
  // Starts a factor with no sign in front: allows "2x", "3(x+1)", "x sin x".
  const startsFactor = () => {
    const t = peek()
    return t && (t.t === 'num' || t.t === 'id' || (t.t === 'op' && t.v === '('))
  }
  function term(): Node {
    let node = unary()
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = (tokens[pos++] as { v: '*' | '/' }).v
        node = { k: 'bin', op, a: node, b: unary() }
      } else if (startsFactor()) {
        node = { k: 'bin', op: '*', a: node, b: power() }
      } else return node
    }
  }
  function unary(): Node {
    if (isOp('-')) {
      pos++
      return { k: 'neg', a: unary() }
    }
    if (isOp('+')) {
      pos++
      return unary()
    }
    return power()
  }
  function power(): Node {
    const base = primary()
    if (isOp('^')) {
      pos++
      return { k: 'bin', op: '^', a: base, b: unary() }
    }
    return base
  }
  function primary(): Node {
    const t = tokens[pos++]
    if (!t) throw new Error('The formula stops too early.')
    if (t.t === 'num') return { k: 'num', v: t.v }
    if (t.t === 'id') {
      if (t.v === 'x') return { k: 'x' }
      if (t.v === 'pi') return { k: 'num', v: Math.PI }
      if (t.v === 'e') return { k: 'num', v: Math.E }
      if (t.v.length === 1 && (PARAM_LETTERS.includes(t.v) || t.v === Y)) return { k: 'param', name: t.v }
      // A function: "sin(x)", or "sin x" without brackets.
      return { k: 'call', f: t.v, a: isOp('(') ? primary() : power() }
    }
    if (t.v === '(') {
      const inner = expr()
      if (!isOp(')')) throw new Error('A bracket isn’t closed.')
      pos++
      return inner
    }
    throw new Error(`Unexpected “${t.v}”.`)
  }

  const tree = expr()
  if (pos < tokens.length) throw new Error('Check the formula: something extra is at the end.')
  return tree
}

function compile(n: Node): Raw {
  switch (n.k) {
    case 'num': {
      const v = n.v
      return () => v
    }
    case 'x':
      return (x) => x
    case 'param': {
      const name = n.name
      return (_x, p) => p[name] ?? 1
    }
    case 'neg': {
      const a = compile(n.a)
      return (x, p) => -a(x, p)
    }
    case 'call': {
      const f = FUNCS[n.f]
      const a = compile(n.a)
      return (x, p) => f(a(x, p))
    }
    case 'bin': {
      const a = compile(n.a)
      const b = compile(n.b)
      if (n.op === '+') return (x, p) => a(x, p) + b(x, p)
      if (n.op === '-') return (x, p) => a(x, p) - b(x, p)
      if (n.op === '*') return (x, p) => a(x, p) * b(x, p)
      if (n.op === '/') return (x, p) => a(x, p) / b(x, p)
      return (x, p) => Math.pow(a(x, p), b(x, p))
    }
  }
}

function paramsIn(n: Node, out: Set<string>) {
  if (n.k === 'param') out.add(n.name)
  else if (n.k === 'neg' || n.k === 'call') paramsIn(n.a, out)
  else if (n.k === 'bin') {
    paramsIn(n.a, out)
    paramsIn(n.b, out)
  }
  return out
}

export interface Formula {
  /** The function with every parameter at its starting value. */
  fn: Fn
  label: string
  /** Parameters in the order they appear, e.g. [{ name: 'a', shown: 'A' }]. */
  params: { name: string; shown: string }[]
  /** The function for chosen parameter values. */
  withValues: (values: Record<string, number>) => Fn
  /** The parsed formula, for working out its derivative and integral. */
  tree: Node
  /**
   * Set for an equation that mixes x and y ("x² + y² = 25"): left − right as
   * a function of x and y, drawn where it is 0. `fn` is then empty (NaN) and
   * the calculus tools don't apply.
   */
  implicit?: { withValues: (values: Record<string, number>) => Fn2 }
}

/** A formula tree as a function of x, for chosen parameter values. */
export function fnOf(tree: Node, values: Record<string, number> = {}): Fn {
  const raw = compile(tree)
  return (x) => raw(x, values)
}

const MAX_LENGTH = 160

/** Pretty-prints a side of a formula for the plot's label. */
const SUPERSCRIPT: Record<string, string> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' }
const tidy = (t: string) =>
  t
    .trim()
    .replace(/\*/g, '×')
    // Whole-number powers as superscripts: x^4 → x⁴, x^2y → x²y.
    .replace(/\^(\d+)(?![.\d])/g, (_, n: string) => [...n].map((c) => SUPERSCRIPT[c]).join(''))

const usesY = (text: string) => tokenize(text, true).some((t) => t.t === 'id' && t.v === Y)

/** Slider parameters in a tree, keeping the case the teacher wrote ("A" or "a"). */
function paramList(tree: Node, text: string) {
  return [...paramsIn(tree, new Set<string>())]
    .filter((name) => name !== Y)
    .map((name) => ({ name, shown: text.includes(name.toUpperCase()) ? name.toUpperCase() : name }))
}

/**
 * Reads what the teacher typed after "y =":
 * - "2x + 1" or "y = 2x + 1": an ordinary graph of y against x.
 * - "x² + y² = 25", or "x² + y³" (meaning y = x² + y³): an implicit curve.
 * Returns the formula and a tidy label, or an error to show.
 */
export function readFormula(input: string): Formula | { error: string } {
  const text = input.trim()
  if (!text) return { error: 'Type a formula in x, for example 2x + 1.' }
  if (text.length > MAX_LENGTH) return { error: 'That formula is too long.' }
  const sides = text.split('=')
  if (sides.length > 2) return { error: 'Use only one = sign.' }
  try {
    let left: string
    let right: string
    if (sides.length === 2) {
      left = sides[0].trim()
      right = sides[1].trim()
      if (!left || !right) return { error: 'Put something on both sides of the = sign.' }
    } else {
      // The box already says "y =".
      left = 'y'
      right = text
    }
    const explicitLeft = /^(y|f\s*\(\s*x\s*\))$/i.test(left)
    if (explicitLeft && !usesY(right)) return explicitFormula(right)
    return implicitFormula(left, right)
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'That formula can’t be drawn.' }
  }
}

function explicitFormula(text: string): Formula {
  const tree = parse(tokenize(text))
  const raw = compile(tree)
  const withValues = (values: Record<string, number>): Fn => (x) => raw(x, values)
  return {
    fn: withValues({}),
    params: paramList(tree, text),
    withValues,
    tree,
    label: `y = ${tidy(text)}`,
  }
}

function implicitFormula(left: string, right: string): Formula {
  const leftTree = parse(tokenize(left, true))
  const rightTree = parse(tokenize(right, true))
  // The curve is wherever left − right = 0.
  const tree: Node = { k: 'bin', op: '-', a: leftTree, b: rightTree }
  const raw = compile(tree)
  const withValues2 = (values: Record<string, number>): Fn2 => {
    // One scope reused for every point: the graph evaluates this tens of
    // thousands of times per frame.
    const scope: Record<string, number> = { ...values, [Y]: 0 }
    return (x, y) => {
      scope[Y] = y
      return raw(x, scope)
    }
  }
  const nothing: Fn = () => NaN
  return {
    fn: nothing,
    params: paramList(tree, `${left} ${right}`),
    withValues: () => nothing,
    tree,
    implicit: { withValues: withValues2 },
    label: `${tidy(left)} = ${tidy(right)}`,
  }
}

/** "(2, 3)" or "2,3" → a point. */
export function readPoint(input: string): { x: number; y: number } | null {
  const m = /^\s*\(?\s*(-?\d*\.?\d+)\s*,\s*(-?\d*\.?\d+)\s*\)?\s*$/.exec(input.replace(/−/g, '-'))
  return m ? { x: Number(m[1]), y: Number(m[2]) } : null
}
