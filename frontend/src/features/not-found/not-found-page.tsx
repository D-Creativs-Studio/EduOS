import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { useOnboarding } from '@/features/onboarding/state'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'

// One bush from the design's 404 board, as offsets from its base centre.
// [dx, dy, r, tone] — tone 0 dark, 1 mid, 2 light.
const BUSH: [number, number, number, 0 | 1 | 2][] = [
  [-21.6, -13, 14, 0], [20.4, -14, 15, 0], [-8, -25, 18, 1], [10, -29, 19, 1],
  [26, -19, 12, 1], [-24, -21, 11, 1], [-4, -35, 10, 2], [14, -39, 8, 2], [-16, -29, 6, 2],
]
const TONES = ['#2F6B4A', '#4E8F67', '#8CCBA8']

function Bush({ cx, s, flip = false }: { cx: number; s: number; flip?: boolean }) {
  const base = 347.5
  return (
    <g>
      {BUSH.map(([dx, dy, r, t], i) => (
        <circle key={i} cx={cx + (flip ? -dx : dx) * s} cy={base + dy * s} r={r * s} fill={TONES[t]} />
      ))}
      <rect x={cx - 34 * s} y={base - 6 * s} width={68 * s} height={6 * s} rx={3 * s} fill={TONES[0]} />
    </g>
  )
}

/**
 * "This page skipped class" — design: Empty states board, 404.
 * `standalone` is for addresses outside the app, where there's no sidebar.
 */
export function NotFoundPage({ standalone = false }: { standalone?: boolean }) {
  usePageTitle('Page not found')
  const { state } = useOnboarding()
  const [reported, setReported] = useState(false)
  const home = state.completedAt ? '/app' : '/'

  const body = (
    <section
      aria-labelledby="not-found-title"
      className="flex flex-wrap items-center gap-10 rounded-2xl border border-line bg-surface px-6 phone:px-4 py-8 phone:py-5 sm:px-10"
    >
      <div className="flex min-w-0 flex-[3_1_30rem] justify-center">
        <svg
          viewBox="0 0 860 352"
          role="img"
          aria-label="404, with bushes along the ground."
          className="h-auto w-full max-w-[53.75rem] overflow-visible"
        >
          <g fontFamily="Fraunces, Georgia, serif" fontWeight="700" fontSize="460" textAnchor="middle" className="fill-brand-btn" opacity="0.18">
            <text x="145" y="340">4</text>
            <text x="430" y="340">0</text>
            <text x="715" y="340">4</text>
          </g>
          <rect x="0" y="334" width="860" height="18" rx="9" fill="#F1EEE7" />
          <Bush cx={48} s={1.15} />
          <Bush cx={205} s={0.95} />
          <Bush cx={410} s={0.75} flip />
          <Bush cx={640} s={0.9} />
          <Bush cx={815} s={1.2} flip />
        </svg>
      </div>
      <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-3">
        <p className="text-[0.8125rem] font-bold tracking-[0.125rem] text-alert">ERROR 404</p>
        <h1 id="not-found-title" className="font-display text-[2.2rem] leading-[1.1] text-ink sm:text-[2.5rem]">
          This page skipped class
        </h1>
        <p className="max-w-[27.5rem] text-[1.0625rem] leading-relaxed text-ink-soft">
          We looked everywhere, even the staff room. The link may be old, or the page may have moved.
        </p>
        <div className="mt-2 flex flex-wrap gap-2.5">
          <Button asChild className="min-h-12 px-5 phone:px-4">
            <Link to={home}>{state.completedAt ? 'Back to dashboard' : 'Back to EduOS'}</Link>
          </Button>
          <Button
            variant="secondary"
            className="min-h-12 px-5 phone:px-4"
            disabled={reported}
            onClick={() => setReported(true)}
          >
            {reported ? 'Thanks, reported' : 'Report a broken link'}
          </Button>
        </div>
        <p role="status" className={cn('text-sm text-brand-btn', !reported && 'sr-only')}>
          {reported ? 'Thanks. We’ve noted this link so it can be fixed.' : ''}
        </p>
      </div>
    </section>
  )

  if (!standalone) return body
  return (
    <main className="min-h-svh bg-canvas px-4 py-6 phone:py-4 sm:px-8 sm:py-10">
      <div className="mx-auto flex max-w-[75rem] flex-col gap-8 phone:gap-5">
        <Link to={home} className="w-fit rounded-lg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20">
          <Logo />
        </Link>
        {body}
      </div>
    </main>
  )
}
