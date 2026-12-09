// Illustrations from the "Empty states" board of the EduOS design canvas.
// The board's forest green and mint follow the school's brand colour
// (brand-btn / brand-soft); amber, sage and the grey lines stay fixed.
import type { ReactNode } from 'react'

export type EmptyKind =
  | 'students'
  | 'register'
  | 'results'
  | 'payments'
  | 'caught-up'
  | 'search'
  | 'messages'
  | 'offline'

const INK = 'stroke-brand-btn'
const AMBER = '#F2B279'
const SAGE = '#7FC4A2'
const LINE = '#D5D0C6'
const line = {
  strokeWidth: 2.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

/** Small plus-shaped sparkle used around every illustration. */
function Spark({ x, y, r = 6, color }: { x: number; y: number; r?: number; color: string }) {
  return (
    <path
      d={`M${x} ${y - r}v${r * 2}M${x - r} ${y}h${r * 2}`}
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
    />
  )
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <>
      <ellipse cx="120" cy="96" rx="92" ry="70" className="fill-brand-soft" />
      <ellipse cx="120" cy="162" rx="70" ry="6" className="fill-brand-btn" opacity="0.1" />
      {children}
    </>
  )
}

const ART: Record<EmptyKind, ReactNode> = {
  students: (
    <Frame>
      <rect x="58" y="58" width="124" height="88" rx="8" fill="#fff" className={INK} {...line} />
      <path d="M120 58v88" className={INK} {...line} />
      <path d="M72 76h34M72 92h34M72 108h34M72 124h24" stroke={LINE} strokeWidth="3" strokeLinecap="round" />
      <path d="M134 76h34M134 92h34M134 108h20" stroke={LINE} strokeWidth="3" strokeLinecap="round" />
      <circle cx="66" cy="76" r="2.5" fill={SAGE} />
      <circle cx="66" cy="92" r="2.5" fill={SAGE} />
      <circle cx="66" cy="108" r="2.5" fill={SAGE} />
      <circle cx="176" cy="132" r="17" className="fill-brand-btn" />
      <path d="M176 124v16M168 132h16" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <path d="M88 40l14-8 14 8-14 8z" className="fill-brand-btn" />
      <path d="M93 43v7c0 3 18 3 18 0v-7" className="fill-brand-btn" />
      <path d="M116 40v9" className={INK} {...line} />
      <Spark x={190} y={50} color={AMBER} />
      <Spark x={48} y={140} r={4.2} color={SAGE} />
    </Frame>
  ),
  register: (
    <Frame>
      <rect x="66" y="44" width="86" height="108" rx="10" fill="#fff" className={INK} {...line} />
      <rect x="92" y="36" width="34" height="16" rx="5" className="fill-brand-btn" />
      <path d="M80 74l5 5 9-10M80 98l5 5 9-10" className={INK} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="79" y="116" width="15" height="15" rx="3" fill="none" stroke={LINE} strokeWidth="2.5" />
      <path d="M104 75h34M104 99h28M104 124h32" stroke={LINE} strokeWidth="3" strokeLinecap="round" />
      <circle cx="168" cy="112" r="26" fill={AMBER} className={INK} {...line} />
      <circle cx="168" cy="112" r="19" fill="#fff" />
      <path d="M168 100v12l8 6" className={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      <Spark x={52} y={56} r={4.8} color={SAGE} />
      <Spark x={196} y={66} color={AMBER} />
    </Frame>
  ),
  results: (
    <Frame>
      <g transform="rotate(-6 112 98)">
        <rect x="66" y="42" width="92" height="114" rx="8" fill="#fff" className={INK} {...line} />
        <path d="M80 62h44" className={INK} strokeWidth="4" strokeLinecap="round" />
        <path d="M80 80h62M80 94h62M80 108h48M80 122h56" stroke={LINE} strokeWidth="3" strokeLinecap="round" strokeDasharray="6 6" />
        <circle cx="138" cy="136" r="12" className="fill-brand-soft" stroke={SAGE} strokeWidth="2.5" />
        <text x="138" y="141" textAnchor="middle" fontFamily="Georgia,serif" fontSize="14" fontWeight="700" className="fill-brand-btn">
          ?
        </text>
      </g>
      <g transform="rotate(35 172 90)">
        <rect x="166" y="44" width="13" height="72" rx="3" fill={AMBER} className={INK} {...line} />
        <path d="M166 116l6.5 14 6.5-14z" fill="#F7F4EE" className={INK} {...line} />
        <rect x="166" y="44" width="13" height="10" className="fill-brand-btn" />
      </g>
      <Spark x={52} y={62} color={AMBER} />
      <Spark x={196} y={140} r={4.2} color={SAGE} />
    </Frame>
  ),
  payments: (
    <Frame>
      <path d="M70 38h76v112l-9.5-7-9.5 7-9.5-7-9.5 7-9.5-7-9.5 7-9.5-7-9.5 7z" fill="#fff" className={INK} {...line} />
      <path d="M84 58h48" className={INK} strokeWidth="4" strokeLinecap="round" />
      <path d="M84 76h30M84 92h36M84 108h24" stroke={LINE} strokeWidth="3" strokeLinecap="round" />
      <path d="M124 76h8M124 92h8M124 108h8" stroke={LINE} strokeWidth="3" strokeLinecap="round" />
      <circle cx="164" cy="118" r="24" fill={AMBER} className={INK} {...line} />
      <circle cx="164" cy="118" r="17" fill="none" className={INK} strokeWidth="1.5" opacity="0.5" />
      <path d="M157 128v-20l14 20v-20M153 115h22M153 121h22" className={INK} {...line} fill="none" />
      <Spark x={56} y={120} r={4.8} color={SAGE} />
      <Spark x={194} y={72} color={AMBER} />
    </Frame>
  ),
  'caught-up': (
    <Frame>
      <path d="M58 112l18-44h88l18 44" fill="#fff" className={INK} {...line} />
      <path d="M58 112h36l6 14h40l6-14h36v30a6 6 0 0 1-6 6H64a6 6 0 0 1-6-6z" fill="#F7F4EE" className={INK} {...line} />
      <path d="M84 84h72M78 98h84" stroke={LINE} strokeWidth="3" strokeLinecap="round" />
      <circle cx="120" cy="50" r="20" className="fill-brand-btn" />
      <path d="M111 50l6 6 12-13" stroke="#fff" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Spark x={80} y={36} color={AMBER} />
      <Spark x={166} y={38} r={4.8} color={SAGE} />
      <Spark x={190} y={100} r={4.2} color={AMBER} />
    </Frame>
  ),
  search: (
    <Frame>
      <rect x="64" y="42" width="80" height="104" rx="8" fill="#fff" className={INK} {...line} />
      <path d="M78 62h40M78 78h52M78 94h30" stroke={LINE} strokeWidth="3" strokeLinecap="round" />
      <circle cx="146" cy="100" r="26" className="fill-brand-soft stroke-brand-btn" fillOpacity="0.85" {...line} />
      <path d="M140 92c0-5 4-8 7-8s7 3 7 7c0 5-7 6-7 11M147 109v.5" className={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M165 119l18 18" className={INK} strokeWidth="7" strokeLinecap="round" />
      <Spark x={52} y={128} r={4.8} color={SAGE} />
      <Spark x={188} y={58} color={AMBER} />
    </Frame>
  ),
  messages: (
    <Frame>
      <path d="M58 52h78a10 10 0 0 1 10 10v36a10 10 0 0 1-10 10H86l-16 14v-14H58a10 10 0 0 1-10-10V62a10 10 0 0 1 10-10z" fill="#fff" className={INK} {...line} />
      <path d="M64 72h54M64 86h40" stroke={LINE} strokeWidth="3" strokeLinecap="round" />
      <path d="M182 88h-58a10 10 0 0 0-10 10v28a10 10 0 0 0 10 10h38l14 12v-12h6a10 10 0 0 0 10-10V98a10 10 0 0 0-10-10z" className="fill-brand-btn" />
      <circle cx="136" cy="112" r="3.5" fill="#fff" />
      <circle cx="150" cy="112" r="3.5" fill="#fff" />
      <circle cx="164" cy="112" r="3.5" fill="#fff" />
      <Spark x={190} y={56} color={AMBER} />
      <Spark x={40} y={132} r={4.2} color={SAGE} />
    </Frame>
  ),
  offline: (
    <Frame>
      <path d="M82 128h80a26 26 0 0 0 0-52 34 34 0 0 0-64-6 26 26 0 0 0-16 58z" fill="#fff" className={INK} {...line} />
      <path d="M104 100a24 24 0 0 1 34 0M112 110a12 12 0 0 1 18 0" stroke={LINE} strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <circle cx="121" cy="118" r="3.5" className="fill-brand-btn" />
      <path d="M92 72l58 52" stroke="#B4400B" strokeWidth="3.5" strokeLinecap="round" />
      <Spark x={56} y={54} r={4.8} color={AMBER} />
      <Spark x={192} y={140} r={4.2} color={SAGE} />
    </Frame>
  ),
}

/** Decorative: the empty state's heading says the same thing in words. */
export function EmptyIllustration({
  kind,
  className,
}: {
  kind: EmptyKind
  className?: string
}) {
  return (
    <svg
      viewBox="0 0 240 180"
      aria-hidden="true"
      className={className}
      width="220"
      height="165"
    >
      {ART[kind]}
    </svg>
  )
}
