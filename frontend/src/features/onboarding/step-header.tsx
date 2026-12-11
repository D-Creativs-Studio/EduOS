import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export function StepHeader({
  eyebrow,
  title,
  description,
  icon,
}: {
  eyebrow: string
  title: string
  description: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className="mb-7 short:mb-5 tight:mb-4">
      {icon ? (
        <div className="mb-5 phone:mb-4 grid size-11 place-items-center rounded-2xl bg-primary-soft text-primary short:mb-4 short:size-10">
          {icon}
        </div>
      ) : null}
      <p className="text-[0.6875rem] font-bold uppercase tracking-[0.18em] text-accent">
        {eyebrow}
      </p>
      <h1 className="mt-2.5 text-balance font-display text-[1.85rem] leading-[1.08] text-ink sm:text-[2.2rem] short:mt-2 short:text-[1.85rem] tight:text-[1.6rem]">
        {title}
      </h1>
      <p className="mt-2.5 max-w-lg text-pretty text-[0.9375rem] leading-relaxed text-ink-soft short:mt-2 short:text-sm tight:line-clamp-2">
        {description}
      </p>
    </div>
  )
}

/** Shared Back / Continue footer for the middle setup steps. */
export function StepActions({
  backTo,
  continueLabel = 'Continue',
  onContinue,
  extra,
}: {
  backTo: string
  continueLabel?: string
  /** Omit to make Continue a submit button for the surrounding form. */
  onContinue?: () => void
  extra?: ReactNode
}) {
  const navigate = useNavigate()
  return (
    <div className="mt-7 flex flex-col-reverse gap-3 border-t border-line pt-5 short:mt-5 short:pt-4 tight:mt-4 tight:pt-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center justify-center gap-1 sm:justify-start">
        <Button type="button" variant="ghost" onClick={() => navigate(backTo)}>
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back
        </Button>
        {extra}
      </div>
      <Button
        type={onContinue ? 'button' : 'submit'}
        size="lg"
        onClick={onContinue}
        className="sm:min-w-44"
      >
        {continueLabel}
        <ArrowRight className="size-4" aria-hidden="true" />
      </Button>
    </div>
  )
}
