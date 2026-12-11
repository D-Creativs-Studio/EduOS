// An illustrated tutor portrait. It blinks, and its mouth moves while the
// tutor is speaking. Drawn from a few traits rather than photos.
import { useId } from 'react'
import { cn } from '@/lib/utils'
import type { Look } from './tutors'

function darker(hex: string, k = 0.8) {
  const n = parseInt(hex.slice(1), 16)
  const c = (v: number) => Math.round(v * k)
  return `rgb(${c((n >> 16) & 255)} ${c((n >> 8) & 255)} ${c(n & 255)})`
}

export function Avatar({
  look,
  talking = false,
  size = 96,
  className,
  label,
}: {
  look: Look
  talking?: boolean
  size?: number
  className?: string
  label?: string
}) {
  const { skin, hair, hairColour, head, headColour = '#444', beard, glasses, outfit, backdrop } = look
  const shadow = darker(skin, 0.82)
  const clip = `avatar${useId().replace(/:/g, '')}`
  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      className={cn('shrink-0', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <clipPath id={clip}>
          <circle cx="100" cy="100" r="100" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="200" height="200" fill={backdrop} />
        <circle cx="100" cy="100" r="100" fill="white" opacity="0.12" />

        {/* Long hair falls behind the shoulders. */}
        {hair === 'long' ? <path d="M48 92 Q44 170 62 196 L138 196 Q156 170 152 92 Q100 40 48 92Z" fill={hairColour} /> : null}
        {hair === 'wig' ? (
          <g fill={hairColour}>
            <circle cx="52" cy="104" r="20" />
            <circle cx="50" cy="132" r="18" />
            <circle cx="148" cy="104" r="20" />
            <circle cx="150" cy="132" r="18" />
          </g>
        ) : null}

        {/* Shoulders and neck. */}
        <path d="M20 200 Q24 150 70 142 L130 142 Q176 150 180 200Z" fill={outfit} />
        <path d="M70 142 L100 170 L130 142" fill="none" stroke={darker(outfit, 0.7)} strokeWidth="4" />
        <rect x="84" y="118" width="32" height="30" rx="10" fill={shadow} />

        {/* Head. */}
        <ellipse cx="57" cy="100" rx="8" ry="12" fill={shadow} />
        <ellipse cx="143" cy="100" rx="8" ry="12" fill={shadow} />
        <ellipse cx="100" cy="94" rx="43" ry="50" fill={skin} />

        {/* Hair on top. */}
        {hair === 'short' ? <path d="M58 88 Q58 44 100 42 Q142 44 142 88 Q132 62 100 60 Q68 62 58 88Z" fill={hairColour} /> : null}
        {hair === 'curly' ? (
          <g fill={hairColour}>
            {[64, 78, 92, 106, 120, 134].map((x, i) => (
              <circle key={x} cx={x} cy={i % 2 ? 50 : 56} r="13" />
            ))}
            <circle cx="58" cy="72" r="10" />
            <circle cx="142" cy="72" r="10" />
          </g>
        ) : null}
        {hair === 'afro' ? <ellipse cx="100" cy="56" rx="56" ry="36" fill={hairColour} /> : null}
        {hair === 'long' || hair === 'bun' ? (
          <path d="M56 96 Q54 44 100 42 Q146 44 144 96 Q138 64 100 62 Q66 62 56 96Z" fill={hairColour} />
        ) : null}
        {hair === 'bun' ? <circle cx="100" cy="36" r="17" fill={hairColour} /> : null}
        {hair === 'wild' ? (
          <path
            d="M50 96 L40 70 L58 74 L52 46 L72 58 L76 32 L92 50 L102 26 L112 48 L128 30 L130 56 L150 46 L144 74 L162 70 L150 96 Q140 66 100 62 Q60 66 50 96Z"
            fill={hairColour}
          />
        ) : null}
        {hair === 'wig' ? <path d="M54 100 Q50 40 100 38 Q150 40 146 100 Q140 62 100 60 Q60 62 54 100Z" fill={hairColour} /> : null}
        {hair === 'bald' ? (
          <path d="M57 96 Q56 76 64 70 L66 98Z M143 96 Q144 76 136 70 L134 98Z" fill={hairColour} />
        ) : null}

        {/* Headwear. */}
        {head === 'gele' ? (
          <g fill={headColour}>
            <path d="M50 78 Q52 28 100 26 Q150 28 152 78 Q130 58 100 58 Q70 58 50 78Z" />
            <path d="M44 62 Q76 20 104 32 Q74 30 62 66Z" fill={darker(headColour, 0.8)} />
            <path d="M156 58 Q128 18 98 30 Q128 30 140 66Z" fill={darker(headColour, 0.7)} />
          </g>
        ) : null}
        {head === 'turban' ? (
          <g fill={headColour}>
            <ellipse cx="100" cy="54" rx="48" ry="26" />
            <path d="M54 62 Q100 36 146 62" fill="none" stroke={darker(headColour, 0.8)} strokeWidth="5" />
            <path d="M58 52 Q100 26 142 52" fill="none" stroke={darker(headColour, 0.85)} strokeWidth="4" />
          </g>
        ) : null}
        {head === 'cap' ? <path d="M58 70 Q60 38 100 36 Q140 38 142 70Z" fill={headColour} /> : null}
        {head === 'fila' ? <path d="M58 72 L64 30 Q100 20 136 30 L142 72 Q100 60 58 72Z" fill={headColour} /> : null}
        {head === 'crown' ? (
          <g>
            <path d="M54 76 Q100 50 146 76 L146 60 Q100 40 54 60Z" fill={darker(outfit, 0.9)} />
            <path d="M60 60 L64 30 L80 48 L100 22 L120 48 L136 30 L140 60Z" fill={headColour} />
            <circle cx="100" cy="44" r="5" fill="#dc2626" />
          </g>
        ) : null}

        {/* Face. */}
        <g className="tutor-blink">
          <ellipse cx="82" cy="96" rx="5.5" ry="6.5" fill="#1f1610" />
          <ellipse cx="118" cy="96" rx="5.5" ry="6.5" fill="#1f1610" />
        </g>
        <path d="M72 84 Q82 78 92 84 M108 84 Q118 78 128 84" fill="none" stroke={hair === 'none' || hair === 'bald' ? darker(skin, 0.55) : hairColour} strokeWidth="4" strokeLinecap="round" />
        <path d="M100 100 Q96 114 102 116" fill="none" stroke={darker(skin, 0.65)} strokeWidth="3" strokeLinecap="round" />
        {glasses ? (
          <g fill="none" stroke="#1f2937" strokeWidth="3">
            <circle cx="82" cy="96" r="13" />
            <circle cx="118" cy="96" r="13" />
            <path d="M95 96 L105 96" />
          </g>
        ) : null}

        {/* Beard sits under the mouth. */}
        {beard === 'full' ? <path d="M60 104 Q62 150 100 156 Q138 150 140 104 Q130 132 100 134 Q70 132 60 104Z" fill={hairColour} /> : null}
        {beard === 'goatee' ? <path d="M88 132 Q100 152 112 132 Q100 140 88 132Z" fill={hairColour} /> : null}

        <g className={talking ? 'tutor-talk' : undefined}>
          <path d="M86 126 Q100 138 114 126 Q100 130 86 126Z" fill="#6b1d1d" stroke="#3f0f0f" strokeWidth="2" strokeLinejoin="round" />
        </g>
        {beard === 'moustache' || beard === 'full' ? (
          <path d="M80 122 Q100 110 120 122 Q100 118 80 122Z" fill={hairColour} stroke={hairColour} strokeWidth="4" strokeLinejoin="round" />
        ) : null}
      </g>
    </svg>
  )
}
