import { Info } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { TextField } from '@/components/ui/field'
import { SelectField } from '@/components/ui/select'
import { useOnboarding } from '@/features/onboarding/state'
import { ACADEMIC_SESSIONS, TERMS } from '@/lib/nigeria'

const sessionOptions = ACADEMIC_SESSIONS.map((s) => ({ value: s, label: `${s} session` }))
const termOptions = TERMS.map((t) => ({ value: t, label: `${t} term` }))
const WEEK = 7 * 24 * 60 * 60 * 1000

/**
 * Edit the current session, term and dates from inside the app.
 * `trigger` is the element that opens it (rendered as the dialog trigger).
 */
export function EditTermDialog({ trigger }: { trigger: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="animate-pop left-1/2 top-1/2 w-[min(92vw,560px)] -translate-x-1/2 -translate-y-1/2">
        {/* Remount each time so the form starts from the saved term. */}
        {open ? <TermForm onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function TermForm({ onDone }: { onDone: () => void }) {
  const { state, patchTerm } = useOnboarding()
  const notify = useNotify()
  const [term, setTerm] = useState(state.term)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const start = new Date(term.startDate).getTime()
  const end = new Date(term.endDate).getTime()
  const validRange = Number.isFinite(start) && Number.isFinite(end) && end > start
  const weeks = validRange ? Math.round((end - start) / WEEK) : null

  function update(field: keyof typeof term, value: string) {
    setTerm((cur) => ({ ...cur, [field]: value }))
    setErrors((cur) => ({ ...cur, [field]: '' }))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (!term.startDate) next.startDate = 'Choose the first day of term.'
    if (!term.endDate) next.endDate = 'Choose the last day of term.'
    if (term.startDate && term.endDate && !validRange) {
      next.endDate = 'The end date must come after the start date.'
    }
    setErrors(next)
    if (Object.keys(next).length) {
      window.setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)
      return
    }
    patchTerm(term)
    notify('Term saved', `${term.term} term · ${term.session}`)
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 phone:gap-4">
      <div>
        <DialogTitle className="font-display text-2xl text-ink">Session and term</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted">
          Fees, attendance and results are grouped by the term your school is in now.
        </DialogDescription>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Academic session"
          value={term.session}
          onValueChange={(v) => update('session', v)}
          options={sessionOptions}
        />
        <SelectField
          label="Term"
          value={term.term}
          onValueChange={(v) => update('term', v)}
          options={termOptions}
        />
        <TextField
          label="Term starts"
          type="date"
          value={term.startDate}
          onChange={(e) => update('startDate', e.target.value)}
          error={errors.startDate}
        />
        <TextField
          label="Term ends"
          type="date"
          min={term.startDate || undefined}
          value={term.endDate}
          onChange={(e) => update('endDate', e.target.value)}
          error={errors.endDate}
          hint={weeks && weeks > 0 ? `That's about ${weeks} weeks.` : undefined}
        />
      </div>
      <div className="flex items-start gap-3 rounded-xl bg-brand-soft p-4">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-btn" aria-hidden="true" />
        <p className="text-[0.8125rem] leading-relaxed text-ink-soft">
          When the term rolls over, set the next one here. Everything stays linked to its own term.
        </p>
      </div>
      <div className="flex justify-end gap-2.5">
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit">Save term</Button>
      </div>
    </form>
  )
}
