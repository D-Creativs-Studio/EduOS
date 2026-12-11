import { Check } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { ONBOARDING_STEPS } from './steps-meta'

interface StepperProps {
  /** Index of the step on screen; -1 when none (e.g. the ready screen). */
  current: number
  /** Which steps have been completed, in step order. */
  done: boolean[]
  /** Highest step index the user may jump to. */
  reachable: number
}

/** Vertical step list for the dark onboarding rail. */
export function RailStepper({ current, done, reachable }: StepperProps) {
  return (
    <nav aria-label="Setup steps">
      <ol className="relative space-y-1">
        {ONBOARDING_STEPS.map((step, index) => {
          const isCurrent = index === current
          const isDone = done[index] && !isCurrent
          const canVisit = index <= reachable && !isCurrent
          const last = index === ONBOARDING_STEPS.length - 1

          const body = (
            <>
              <span className="relative flex flex-col items-center self-stretch">
                <span
                  className={cn(
                    'relative z-10 grid size-7 shrink-0 place-items-center rounded-full text-[0.6875rem] font-semibold tabular-nums transition-colors',
                    isCurrent && 'bg-white text-[#08271c] shadow-[0_0_0_0.25rem_rgb(255_255_255/0.12)]',
                    isDone && 'bg-[#7fbf9a] text-[#08271c]',
                    !isCurrent && !isDone && 'border border-white/20 text-white/50',
                  )}
                >
                  {isDone ? (
                    <Check className="size-3.5" strokeWidth={3} aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                {!last ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      'absolute top-7 -bottom-1 w-px',
                      done[index] ? 'bg-[#7fbf9a]/50' : 'bg-white/12',
                    )}
                  />
                ) : null}
              </span>
              <span className="min-w-0 pb-4 pt-0.5 short:pb-2.5 tight:pb-2">
                <span
                  className={cn(
                    'block text-sm font-medium',
                    isCurrent ? 'text-white' : isDone ? 'text-white/80' : 'text-white/50',
                  )}
                >
                  {step.label}
                </span>
                <span
                  className={cn(
                    'mt-0.5 block text-xs tight:hidden',
                    isCurrent ? 'text-white/60' : 'text-white/35',
                  )}
                >
                  {step.detail}
                </span>
              </span>
            </>
          )

          return (
            <li key={step.slug}>
              {canVisit ? (
                <Link
                  to={`/onboarding/${step.slug}`}
                  className="-mx-2 flex gap-3.5 rounded-lg px-2 pt-1 transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                >
                  {body}
                  <span className="sr-only">{isDone ? '(completed)' : ''}</span>
                </Link>
              ) : (
                <div
                  className="-mx-2 flex gap-3.5 px-2 pt-1"
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  {body}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** Compact progress bar for small screens. */
export function MobileStepper({ current }: { current: number }) {
  const total = ONBOARDING_STEPS.length
  const finished = current < 0
  return (
    <div className="px-5 phone:px-4 pb-3 sm:px-8">
      <div className="flex items-center justify-between gap-4 text-xs">
        <span className="font-medium text-ink-soft">
          {finished ? 'Setup complete' : `Step ${current + 1} of ${total}`}
        </span>
        {!finished ? (
          <span className="truncate text-muted">
            {ONBOARDING_STEPS[current]?.label}
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {ONBOARDING_STEPS.map((step, index) => (
          <span
            key={step.slug}
            className={cn(
              'h-1 flex-1 rounded-full transition-colors duration-300',
              finished || index <= current ? 'bg-primary' : 'bg-line',
            )}
          />
        ))}
      </div>
    </div>
  )
}
