import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'

/** Asks for a short note before sending something back or declining it. */
export function NoteDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  danger,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel: string
  danger?: boolean
  onConfirm: (note: string) => void
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!note.trim()) {
      setError('Add a short note so they know what to change.')
      return
    }
    onConfirm(note.trim())
    setNote('')
    setError('')
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setError('')
        onOpenChange(next)
      }}
    >
      <DialogContent className="animate-pop left-1/2 top-1/2 w-[min(92vw,30rem)] -translate-x-1/2 -translate-y-1/2">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div>
            <DialogTitle className="font-display text-2xl">{title}</DialogTitle>
            {description ? (
              <DialogDescription className="mt-1 text-sm text-muted">{description}</DialogDescription>
            ) : null}
          </div>
          <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
            Note
            <textarea
              rows={4}
              value={note}
              autoFocus
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'note-error' : undefined}
              onChange={(e) => setNote(e.target.value)}
              className="resize-none rounded-[0.625rem] border border-line-strong bg-surface px-3.5 py-2.5 text-[0.9375rem] font-normal outline-none focus:border-brand-btn focus:ring-4 focus:ring-brand-btn/15 aria-invalid:border-owe"
            />
            {error ? (
              <span id="note-error" className="text-[0.8125rem] font-medium text-owe">
                {error}
              </span>
            ) : null}
          </label>
          <div className="flex justify-end gap-2.5">
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" className={danger ? 'bg-owe hover:bg-[#7f2508]' : undefined}>
              {confirmLabel}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
