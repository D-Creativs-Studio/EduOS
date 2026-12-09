import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { TextField } from '@/components/ui/field'
import { SelectField } from '@/components/ui/select'
import { useOnboarding } from '@/features/onboarding/state'
import { NIGERIAN_STATES, SCHOOL_TYPES } from '@/lib/nigeria'

const stateOptions = NIGERIAN_STATES.map((s) => ({ value: s, label: s }))
const typeOptions = SCHOOL_TYPES.map((t) => ({ value: t, label: t }))

/** Edit the school's type, location and motto. Replaces the old onboarding step. */
export function EditProfileDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="animate-pop left-1/2 top-1/2 w-[min(92vw,560px)] -translate-x-1/2 -translate-y-1/2">
        {/* Remount the form each time so it starts from the saved values. */}
        {open ? <ProfileForm onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function ProfileForm({ onDone }: { onDone: () => void }) {
  const { state, patchProfile } = useOnboarding()
  const notify = useNotify()
  const [form, setForm] = useState({
    type: state.profile.type,
    state: state.profile.state,
    city: state.profile.city,
    motto: state.profile.motto,
  })
  const [errors, setErrors] = useState<Record<string, string>>({})

  function update(field: keyof typeof form, value: string) {
    setForm((cur) => ({ ...cur, [field]: value }))
    setErrors((cur) => ({ ...cur, [field]: '' }))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (!form.type) next.type = 'Choose the type of school you run.'
    if (!form.state) next.state = 'Choose your state.'
    if (!form.city.trim()) next.city = 'Enter the town or city.'
    setErrors(next)
    if (Object.keys(next).length) {
      window.setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)
      return
    }
    patchProfile({ ...form, city: form.city.trim(), motto: form.motto.trim() })
    notify('Profile saved', 'Parents see the new details on the portal.')
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5 phone:gap-4">
      <div>
        <DialogTitle className="font-display text-2xl text-ink">Edit school profile</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted">
          Shown on invoices, report cards and the parent portal.
        </DialogDescription>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="School type"
          placeholder="Choose a type"
          value={form.type}
          onValueChange={(v) => update('type', v)}
          options={typeOptions}
          error={errors.type}
        />
        <SelectField
          label="State"
          placeholder="Select a state"
          value={form.state}
          onValueChange={(v) => update('state', v)}
          options={stateOptions}
          error={errors.state}
        />
        <TextField
          label="Town or city"
          placeholder="e.g. Aba"
          value={form.city}
          onChange={(e) => update('city', e.target.value)}
          error={errors.city}
        />
        <TextField
          label="School motto"
          optional
          placeholder="e.g. Knowledge and character"
          value={form.motto}
          onChange={(e) => update('motto', e.target.value)}
        />
      </div>
      <div className="flex justify-end gap-2.5">
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit">Save profile</Button>
      </div>
    </form>
  )
}
