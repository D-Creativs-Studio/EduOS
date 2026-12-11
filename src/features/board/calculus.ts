// Calculus for the BoardOS graph: the exact derivative of a formula, its
// integral when it has a standard one, and numbers worked out the way they
// are taught (tangent lines, turning points, area under a curve, volume of
// revolution). Works on the formula tree from expr.ts; nothing is eval'd.
import { fnOf } from './expr'
import type { Fn, Node } from './expr'

const num = (v: number): Node => ({ k: 'num', v })
const X: Node = { k: 'x' }
const bin = (op: '+' | '-' | '*' | '/' | '^', a: Node, b: Node): Node => ({ k: 'bin', op, a, b })
const call = (f: string, a: Node): Node => ({ k: 'call', f, a })
const neg = (a: Node): Node => ({ k: 'neg', a })

/** Does the formula depend on x? */
export function hasX(n: Node): boolean {
  if (n.k === 'x') return true
  if (n.k === 'num' || n.k === 'param') return false
  if (n.k === 'neg' || n.k === 'call') return hasX(n.a)
  return hasX(n.a) || hasX(n.b)
}

const isNum = (n: Node): n is { k: 'num'; v: number } => n.k === 'num'
/** Is this node exactly the number v? (Not a type guard, so it doesn't narrow.) */
const isVal = (n: Node, v: number): boolean => n.k === 'num' && Math.abs(n.v - v) < 1e-12

/* ---------- Tidying a formula ---------- */

export function simplify(n: Node): Node {
  switch (n.k) {
    case 'num':
    case 'x':
    case 'param':
      return n
    case 'neg': {
      const a = simplify(n.a)
      if (isNum(a)) return num(-a.v)
      if (a.k === 'neg') return a.a
      if (a.k === 'bin' && a.op === '*' && isNum(a.a)) return simplify(bin('*', num(-a.a.v), a.b))
      return neg(a)
    }
    case 'call': {
      const a = simplify(n.a)
      if (isNum(a) && n.f !== 'sqrt') {
        const v = fnOf(call(n.f, a))(0)
        if (Number.isFinite(v) && Math.abs(v - Math.round(v)) < 1e-12) return num(Math.round(v))
      }
      return call(n.f, a)
    }
    case 'bin': {
      const a = simplify(n.a)
      const b = simplify(n.b)
      const both = isNum(a) && isNum(b)
      switch (n.op) {
        case '+':
          if (both) return num(a.v + b.v)
          if (isVal(a, 0)) return b
          if (isVal(b, 0)) return a
          if (b.k === 'neg') return simplify(bin('-', a, b.a))
          if (isNum(b) && b.v < 0) return bin('-', a, num(-b.v))
          return bin('+', a, b)
        case '-':
          if (both) return num(a.v - b.v)
          if (isVal(b, 0)) return a
          if (isVal(a, 0)) return simplify(neg(b))
          if (b.k === 'neg') return simplify(bin('+', a, b.a))
          if (isNum(b) && b.v < 0) return bin('+', a, num(-b.v))
          if (b.k === 'bin' && b.op === '*' && isNum(b.a) && b.a.v < 0) return simplify(bin('+', a, bin('*', num(-b.a.v), b.b)))
          if (same(a, b)) return num(0)
          return bin('-', a, b)
        case '*':
          if (both) return num(a.v * b.v)
          if (isVal(a, 0) || isVal(b, 0)) return num(0)
          if (isVal(a, 1)) return b
          if (isVal(b, 1)) return a
          if (isVal(a, -1)) return simplify(neg(b))
          if (isNum(b)) return simplify(bin('*', b, a))
          if (a.k === 'neg') return simplify(neg(bin('*', a.a, b)))
          if (b.k === 'neg') return simplify(neg(bin('*', a, b.a)))
          // 2 × (3 × x) → 6x
          if (isNum(a) && b.k === 'bin' && b.op === '*' && isNum(b.a)) return simplify(bin('*', num(a.v * b.a.v), b.b))
          if (isNum(a) && b.k === 'bin' && b.op === '/' && isNum(b.a)) return simplify(bin('/', num(a.v * b.a.v), b.b))
          // 3 × (x⁴/4) → 3x⁴/4, and 2 × (x²/2) → x²
          if (isNum(a) && b.k === 'bin' && b.op === '/' && isNum(b.b)) {
            const q = a.v / b.b.v
            if (Math.abs(q - Math.round(q)) < 1e-12) return simplify(bin('*', num(Math.round(q)), b.a))
            return bin('/', simplify(bin('*', a, b.a)), b.b)
          }
          // x × (3 × y) → 3(x × y): the number moves to the front
          if (b.k === 'bin' && b.op === '*' && isNum(b.a)) return simplify(bin('*', b.a, bin('*', a, b.b)))
          // x × x → x², x × xⁿ → xⁿ⁺¹
          if (same(a, b)) return bin('^', a, num(2))
          if (b.k === 'bin' && b.op === '^' && same(a, b.a) && isNum(b.b)) return bin('^', a, num(b.b.v + 1))
          if (a.k === 'bin' && a.op === '^' && same(b, a.a) && isNum(a.b)) return bin('^', b, num(a.b.v + 1))
          // (2 × x) × y stays, but a number in front always comes first
          if (a.k === 'bin' && a.op === '*' && isNum(a.a)) return simplify(bin('*', a.a, bin('*', a.b, b)))
          return bin('*', a, b)
        case '/':
          if (both && b.v !== 0) {
            const q = a.v / b.v
            if (Math.abs(q - Math.round(q)) < 1e-12) return num(Math.round(q))
          }
          if (isVal(a, 0)) return num(0)
          if (isVal(b, 1)) return a
          if (isNum(b) && b.v < 0) return simplify(neg(bin('/', a, num(-b.v))))
          if (isNum(a) && a.v < 0) return simplify(neg(bin('/', num(-a.v), b)))
          if (a.k === 'neg') return simplify(neg(bin('/', a.a, b)))
          // (u/p)/q → u/(pq)
          if (a.k === 'bin' && a.op === '/' && isNum(a.b) && isNum(b)) return simplify(bin('/', a.a, num(a.b.v * b.v)))
          if (same(a, b)) return num(1)
          if (a.k === 'bin' && a.op === '*' && isNum(a.a) && isNum(b)) {
            const q = a.a.v / b.v
            if (Math.abs(q - Math.round(q)) < 1e-12) return simplify(bin('*', num(Math.round(q)), a.b))
          }
          return bin('/', a, b)
        case '^':
          if (both) return num(a.v ** b.v)
          if (isVal(b, 0)) return num(1)
          if (isVal(b, 1)) return a
          if (a.k === 'bin' && a.op === '^' && isNum(a.b) && isNum(b)) return bin('^', a.a, num(a.b.v * b.v))
          return bin('^', a, b)
      }
    }
  }
}

function same(a: Node, b: Node): boolean {
  if (a.k !== b.k) return false
  switch (a.k) {
    case 'num':
      return Math.abs(a.v - (b as typeof a).v) < 1e-12
    case 'x':
      return true
    case 'param':
      return a.name === (b as typeof a).name
    case 'neg':
      return same(a.a, (b as typeof a).a)
    case 'call':
      return a.f === (b as typeof a).f && same(a.a, (b as typeof a).a)
    case 'bin': {
      const o = b as typeof a
      return a.op === o.op && same(a.a, o.a) && same(a.b, o.b)
    }
  }
}

/* ---------- Differentiation ---------- */

function d(n: Node): Node {
  switch (n.k) {
    case 'num':
    case 'param':
      return num(0)
    case 'x':
      return num(1)
    case 'neg':
      return neg(d(n.a))
    case 'call': {
      const u = n.a
      const du = d(u)
      const outer: Record<string, Node> = {
        sin: call('cos', u),
        cos: neg(call('sin', u)),
        tan: bin('/', num(1), bin('^', call('cos', u), num(2))),
        sqrt: bin('/', num(1), bin('*', num(2), call('sqrt', u))),
        ln: bin('/', num(1), u),
        log: bin('/', num(1), bin('*', u, call('ln', num(10)))),
        exp: call('exp', u),
        abs: bin('/', u, call('abs', u)),
      }
      return bin('*', outer[n.f] ?? num(Number.NaN), du)
    }
    case 'bin': {
      const { a, b } = n
      if (n.op === '+' || n.op === '-') return bin(n.op, d(a), d(b))
      if (n.op === '*') {
        if (!hasX(a)) return bin('*', a, d(b))
        if (!hasX(b)) return bin('*', b, d(a))
        return bin('+', bin('*', d(a), b), bin('*', a, d(b)))
      }
      if (n.op === '/') {
        if (!hasX(b)) return bin('/', d(a), b)
        return bin('/', bin('-', bin('*', d(a), b), bin('*', a, d(b))), bin('^', b, num(2)))
      }
      // Powers
      if (!hasX(b)) return bin('*', bin('*', b, bin('^', a, bin('-', b, num(1)))), d(a))
      if (!hasX(a)) {
        const lnA = isVal(a, Math.E) ? num(1) : call('ln', a)
        return bin('*', bin('*', n, lnA), d(b))
      }
      return bin('*', n, bin('+', bin('*', d(b), call('ln', a)), bin('/', bin('*', b, d(a)), a)))
    }
  }
}

export function derivative(n: Node): Node {
  return simplify(d(n))
}

/* ---------- Integration (standard forms only) ---------- */

/** For an argument like 3x + 1, its slope 3; null if it isn't a straight line in x. */
function slopeOf(u: Node): Node | null {
  const du = derivative(u)
  return hasX(du) ? null : du
}

function integ(n: Node): Node | null {
  if (!hasX(n)) return bin('*', n, X)
  switch (n.k) {
    case 'x':
      return bin('/', bin('^', X, num(2)), num(2))
    case 'neg': {
      const a = integ(n.a)
      return a ? neg(a) : null
    }
    case 'call': {
      const k = slopeOf(n.a)
      if (!k) return null
      const over = (f: Node) => (isVal(k, 1) ? f : bin('/', f, k))
      if (n.f === 'sin') return over(neg(call('cos', n.a)))
      if (n.f === 'cos') return over(call('sin', n.a))
      if (n.f === 'exp') return over(call('exp', n.a))
      if (n.f === 'sqrt') return over(bin('/', bin('*', num(2), bin('^', n.a, num(1.5))), num(3)))
      return null
    }
    case 'bin': {
      const { a, b } = n
      if (n.op === '+' || n.op === '-') {
        const ia = integ(a)
        const ib = integ(b)
        return ia && ib ? bin(n.op, ia, ib) : null
      }
      if (n.op === '*') {
        if (!hasX(a)) {
          const ib = integ(b)
          return ib ? bin('*', a, ib) : null
        }
        if (!hasX(b)) {
          const ia = integ(a)
          return ia ? bin('*', b, ia) : null
        }
        return null
      }
      if (n.op === '/') {
        if (!hasX(b)) {
          const ia = integ(a)
          return ia ? bin('/', ia, b) : null
        }
        // c / (kx + m) → (c/k) ln|kx + m|
        if (!hasX(a)) {
          const k = slopeOf(b)
          if (!k) return null
          return bin('*', bin('/', a, k), call('ln', call('abs', b)))
        }
        return null
      }
      // Powers: (kx + m)ⁿ and e^(kx + m)
      if (!hasX(b)) {
        const k = slopeOf(a)
        if (!k) return null
        if (isVal(b, -1)) return bin('/', call('ln', call('abs', a)), k)
        const n1 = simplify(bin('+', b, num(1)))
        return bin('/', bin('^', a, n1), bin('*', n1, k))
      }
      if (isVal(a, Math.E)) {
        const k = slopeOf(b)
        if (!k) return null
        return isVal(k, 1) ? n : bin('/', n, k)
      }
      return null
    }
    default:
      return null
  }
}

/** An antiderivative F with F′ = f, when f has a standard form; else null. */
export function antiderivative(n: Node): Node | null {
  const f = integ(n)
  return f ? simplify(f) : null
}

/* ---------- Writing a formula the way it's written on the board ---------- */

function showNum(v: number) {
  if (Math.abs(v - Math.PI) < 1e-12) return 'π'
  if (Math.abs(v - Math.E) < 1e-12) return 'e'
  const r = Math.round(v * 1000) / 1000
  // Common fractions read better than decimals.
  for (const q of [2, 3, 4, 5, 6, 8]) {
    const p = v * q
    if (Math.abs(p - Math.round(p)) < 1e-9 && Math.abs(Math.round(p)) < 100 && Math.abs(v - Math.round(v)) > 1e-9) {
      return `${Math.round(p) < 0 ? '−' : ''}${Math.abs(Math.round(p))}/${q}`
    }
  }
  return String(r).replace('-', '−')
}

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' }

const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 } as const

/** A tree as tidy text: 3x² − 4, 2cos(2x), eˣ … */
export function show(n: Node, names: Record<string, string> = {}): string {
  const go = (m: Node, outer = 0): string => {
    switch (m.k) {
      case 'num':
        return outer >= 3 && m.v < 0 ? `(${showNum(m.v)})` : showNum(m.v)
      case 'x':
        return 'x'
      case 'param':
        return names[m.name] ?? m.name
      case 'neg': {
        const s = `−${go(m.a, 2)}`
        return outer >= 2 ? `(${s})` : s
      }
      case 'call': {
        const arg = go(m.a, 0)
        if (m.f === 'sqrt') return `√(${arg})`
        if (m.f === 'abs') return `|${arg}|`
        if (m.f === 'ln' && m.a.k === 'call' && m.a.f === 'abs') return `ln|${go(m.a.a, 0)}|`
        if (m.f === 'exp') return m.a.k === 'x' ? 'eˣ' : `e^(${arg})`
        return `${m.f}(${arg})`
      }
      case 'bin': {
        const p = PREC[m.op]
        let s: string
        if (m.op === '^') {
          const base = m.a.k === 'num' || m.a.k === 'x' || m.a.k === 'param' ? go(m.a, 5) : `(${go(m.a, 0)})`
          const trig = m.a.k === 'call' && ['sin', 'cos', 'tan'].includes(m.a.f)
          if (trig && m.a.k === 'call' && isNum(m.b) && Number.isInteger(m.b.v) && m.b.v > 0 && m.b.v < 10) {
            // sin²(x), the way it's written in class
            s = `${m.a.f}${SUP[String(m.b.v)]}(${go(m.a.a, 0)})`
          } else if (isNum(m.b) && Number.isInteger(m.b.v) && Math.abs(m.b.v) < 10) {
            s = base + String(m.b.v).split('').map((c) => SUP[c]).join('')
          } else if (isVal(m.a, Math.E) && m.b.k === 'x') s = 'eˣ'
          else s = `${base}^(${go(m.b, 0)})`
        } else if (m.op === '*') {
          const left = go(m.a, 2)
          const right = go(m.b, 2)
          // 2x, 3sin(x), x(x + 1): numbers and letters sit side by side.
          const joins = /^[a-zπe√(|]/.test(right) && !/^\d/.test(right) && (m.a.k === 'num' || m.a.k === 'param' || m.a.k === 'x')
          // "a cos(x)", not "acos(x)": a letter before a function name gets a space.
          const spaced = /[a-zπ]$/i.test(left) && /^(sin|cos|tan|ln|log)/.test(right)
          s = joins ? (spaced ? `${left} ${right}` : `${left}${right}`) : `${left} × ${right}`
        } else if (m.op === '/') {
          s = `${go(m.a, 2)}/${go(m.b, 3)}`
        } else {
          s = `${go(m.a, 1)} ${m.op === '+' ? '+' : '−'} ${go(m.b, m.op === '-' ? 2 : 1)}`
        }
        return p < outer ? `(${s})` : s
      }
    }
  }
  return go(n)
}

/* ---------- Numbers ---------- */

/** ∫ f dx from a to b by Simpson's rule. */
export function simpson(f: Fn, a: number, b: number, strips = 400) {
  const n = strips % 2 ? strips + 1 : strips
  const hh = (b - a) / n
  let s = f(a) + f(b)
  for (let i = 1; i < n; i++) s += f(a + i * hh) * (i % 2 ? 4 : 2)
  return (s * hh) / 3
}

export interface Turning {
  x: number
  y: number
  kind: 'Maximum' | 'Minimum' | 'Inflection'
}

/** Where the gradient is zero between lo and hi, and what kind of point it is. */
export function turningPoints(f: Fn, df: Fn, lo: number, hi: number, steps = 600): Turning[] {
  const out: Turning[] = []
  const hh = (hi - lo) / steps
  let prev = df(lo)
  for (let i = 1; i <= steps; i++) {
    const x1 = lo + i * hh
    const cur = df(x1)
    if (Number.isFinite(prev) && Number.isFinite(cur) && (prev === 0 || prev * cur < 0)) {
      // Narrow it down by halving.
      let a = x1 - hh
      let b = x1
      for (let k = 0; k < 40; k++) {
        const m = (a + b) / 2
        if (df(a) * df(m) <= 0) b = m
        else a = m
      }
      const x = (a + b) / 2
      const y = f(x)
      if (Number.isFinite(y) && Math.abs(df(x)) < 1e-3 * (1 + Math.abs(y))) {
        const before = df(x - hh)
        const after = df(x + hh)
        const kind = before > 0 && after < 0 ? 'Maximum' : before < 0 && after > 0 ? 'Minimum' : 'Inflection'
        if (!out.some((t) => Math.abs(t.x - x) < hh * 2)) out.push({ x, y, kind })
      }
    }
    prev = cur
  }
  return out
}
