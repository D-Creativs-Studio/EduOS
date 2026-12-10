import { useState, type FormEvent } from 'react'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { PasswordField } from '@/components/ui/field'
import { passwordProblem } from '@/lib/password'

export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="animate-pop left-1/2 top-1/2 w-[min(92vw,27.5rem)] -translate-x-1/2 -translate-y-1/2">
        {open ? <Form onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  )
}

function Form({ onDone }: { onDone: () => void }) {
  const notify = useNotify()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  function submit(e: FormEvent) {
    e.preventDefault()
    const err: Record<string, string> = {}
    if (!current) err.current = 'Enter your current password.'
    const p = passwordProblem(next, current)
    if (p) err.next = p
    if (confirm !== next) err.confirm = 'The two passwords don’t match.'
    setErrors(err)
    if (Object.keys(err).length) return
    notify('Password changed', 'Use your new password next time you sign in.')
    onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <DialogTitle className="font-display text-2xl">Change password</DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted">
          Other devices stay signed in until they next open EduOS.
        </DialogDescription>
      </div>
      <PasswordField label="Current password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.current} />
      <PasswordField label="New password" autoComplete="new-password" hint="At least 8 characters, with letters and numbers." value={next} onChange={(e) => setNext(e.target.value)} error={errors.next} />
      <PasswordField label="Type it again" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={errors.confirm} />
      <div className="flex justify-end gap-2 pt-1">
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit">Save password</Button>
      </div>
    </form>
  )
}
