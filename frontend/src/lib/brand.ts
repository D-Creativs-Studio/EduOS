import type { CSSProperties } from 'react'

export const DEFAULT_BRAND = '#14523A'

type Rgb = [number, number, number]

const toRgb = (hex: string): Rgb =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb

const toHex = (rgb: Rgb) =>
  '#' +
  rgb
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')

const channel = (v: number) => {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

const luminance = ([r, g, b]: Rgb) =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)

const mix = (a: Rgb, b: Rgb, t: number): Rgb =>
  a.map((v, i) => v + (b[i] - v) * t) as Rgb

/**
 * Turn a school's chosen colour into the three brand tokens the design uses:
 * - `--brand-btn`: the colour, darkened until white text on it passes 4.6:1
 * - `--brand-deep`: a darker shade for hover states and dark surfaces
 * - `--brand-soft`: a light tint for selected rows and soft backgrounds
 *   (a deep tint in dark mode)
 * - `--brand-fg`: the colour for brand text and links; in dark mode it is
 *   lightened until it reads clearly on the dark cards
 */
export function brandVars(color: string | undefined, dark = false): CSSProperties {
  const pick = color && /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_BRAND
  let btn = toRgb(pick)
  for (let n = 0; n < 20 && 1.05 / (luminance(btn) + 0.05) < 4.6; n++) {
    btn = mix(btn, [0, 0, 0], 0.08)
  }
  // Dark cards are #161D1A; brand text on them needs 4.6:1 too.
  const card: Rgb = [22, 29, 26]
  let fg = btn
  for (let n = 0; n < 30 && (luminance(fg) + 0.05) / (luminance(card) + 0.05) < 4.6; n++) {
    fg = mix(fg, [255, 255, 255], 0.1)
  }
  return {
    '--brand-btn': toHex(btn),
    '--brand-deep': toHex(mix(btn, [0, 0, 0], 0.32)),
    '--brand-soft': dark ? toHex(mix(btn, card, 0.72)) : toHex(mix(btn, [255, 255, 255], 0.9)),
    '--brand-fg': dark ? toHex(fg) : toHex(btn),
  } as CSSProperties
}
