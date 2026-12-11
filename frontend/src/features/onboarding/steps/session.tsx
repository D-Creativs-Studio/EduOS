import { Info } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { TextField } from '@/components/ui/field'
import { SelectField } from '@/components/ui/select'
import { ACADEMIC_SESSIONS, TERMS } from '@/lib/nigeria'
import { useOnboarding } from '../state'
import { StepActions, StepHeader } from '../step-header'

const sessionOptions = ACADEMIC_SESSIONS.map((session) => ({
  value: session,
  label: `${session} session`,
}))

const termOptions = TERMS.map((term) => ({
  value: term,
  label: `${term} term`,
}))

export function SessionStep() {
  const { state, patchTerm } = useOnboarding()
  const navigate = useNavigate()
  const [term, setTerm] = useState(state.term)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const start = new Date(term.startDate)
  const end = new Date(term.endDate)
  const validRange =
    Number.isFinite(start.getTime()) &&
    Number.isFinite(end.getTime()) &&
    end > start
  const weeks = validRange
    ? Math.round((end.getTime() - start.getTime()) / (7 * 24 * 60 * 60 * 1000))
    : null

  function update(field: keyof typeof term, value: string) {
    setTerm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const next: Record<string, string> = {}
    if (!term.startDate) next.startDate = 'Choose the first day of term.'
    if (!term.endDate) next.endDate = 'Choose the last day of term.'
    if (term.startDate && term.endDate && !validRange) {
      next.endDate = 'The end date must come after the start date.'
    }

    setErrors(next)
    if (Object.keys(next).length > 0) {
      window.setTimeout(() => {
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      }, 0)
      return
    }

    patchTerm(term)
    navigate('/onboarding/workflows')
  }

  return (
    <div>
      <StepHeader
        eyebrow="Step 3 · Session & term"
        title="Set the current term"
        description="EduOS groups fees, attendance and results by session and term. Start with the term your school is in now."
      />

      <form onSubmit={submit} noValidate className="space-y-5 phone:space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Academic session"
            value={term.session}
            onValueChange={(value) => update('session', value)}
            options={sessionOptions}
          />
          <SelectField
            label="Term"
            value={term.term}
            onValueChange={(value) => update('term', value)}
            options={termOptions}
          />
          <TextField
            label="Term starts"
            type="date"
            value={term.startDate}
            onChange={(event) => update('startDate', event.target.value)}
            error={errors.startDate}
          />
          <TextField
            label="Term ends"
            type="date"
            min={term.startDate || undefined}
            value={term.endDate}
            onChange={(event) => update('endDate', event.target.value)}
            error={errors.endDate}
            hint={weeks && weeks > 0 ? `That's about ${weeks} weeks.` : undefined}
          />
        </div>

        {weeks && weeks > 0 ? (
          <div
            aria-hidden="true"
            className="rounded-xl border border-line bg-surface p-4 shadow-card"
          >
            <div className="flex items-baseline justify-between text-xs text-muted">
              <span>{term.term} term</span>
              <span className="tabular-nums">{weeks} weeks</span>
            </div>
            <div className="mt-2.5 flex gap-[0.1875rem]">
              {Array.from({ length: Math.min(weeks, 20) }, (_, index) => (
                <span key={index} className="h-6 flex-1 rounded-[0.1875rem] bg-primary/80 first:rounded-l-md last:rounded-r-md" />
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex items-start gap-3 rounded-xl bg-primary-soft/60 p-4">
          <Info
            className="mt-0.5 size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <p className="text-[0.8125rem] leading-relaxed text-ink-soft">
            Fees, reminders and report cards use these dates. When the term
            rolls over, you'll set the next one — everything stays linked to its
            own term.
          </p>
        </div>

        <StepActions backTo="/onboarding/verify" />
      </form>
    </div>
  )
}
