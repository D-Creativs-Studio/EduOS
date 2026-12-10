import { ArrowRight, LayoutTemplate, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { Pill } from '@/components/app/kit'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { WorkflowIcon } from '@/components/workflow-icon'
import { STARTER_WORKFLOWS, type StarterWorkflow } from '@/lib/workflows'
import { TEMPLATE_FLOWS } from './data'
import { STEP_EYEBROW, triggerSentence } from './model'

/**
 * The starter automations, behind the "Templates" button. Picking one adds
 * a copy to the school's automations (switched off) and opens it.
 */
export function TemplatesDialog({
  added,
  onUse,
  onBlank,
}: {
  /** Template ids already in the school's list. */
  added: Set<string>
  onUse: (t: StarterWorkflow) => void
  onBlank: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <LayoutTemplate className="size-4" aria-hidden="true" />
          Templates
        </Button>
      </DialogTrigger>
      <DialogContent className="animate-pop left-1/2 top-1/2 flex max-h-[min(88dvh,47.5rem)] w-[min(94vw,55rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 p-0 phone:p-0">
        <div className="flex items-start justify-between gap-4 px-6 phone:px-4 pt-6 phone:pt-4">
          <div>
            <DialogTitle className="font-display text-2xl text-ink">Start from a template</DialogTitle>
            <DialogDescription className="mt-1 text-[0.9375rem] text-ink-soft">
              Ready-made automations Nigerian schools use most. You can change every step after.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Close"
            className="grid size-10 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
          >
            <X className="size-5" aria-hidden="true" />
          </DialogClose>
        </div>

        <ul className="grid min-h-0 gap-3 overflow-y-auto px-6 phone:px-4 pb-6 phone:pb-4 sm:grid-cols-2">
          {STARTER_WORKFLOWS.map((t) => {
            const flow = TEMPLATE_FLOWS[t.id]
            const inUse = added.has(t.id)
            return (
              <li
                key={t.id}
                className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4"
              >
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-btn">
                    <WorkflowIcon icon={t.icon} className="size-5" />
                  </span>
                  <p className="min-w-0 flex-1 text-[1.0625rem] font-semibold text-ink">{t.name}</p>
                  {t.recommended ? <Pill tone="brand">Recommended</Pill> : null}
                </div>
                <p className="text-sm leading-relaxed text-ink-soft">{t.summary}</p>
                {flow ? (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                    <span className="rounded-full bg-[#FCEBD4] px-2.5 py-1 text-[#8A4B08]">
                      {triggerSentence(flow.trigger)}
                    </span>
                    {flow.steps.map((s, i) => (
                      <span key={i} className="inline-flex items-center gap-1.5">
                        <ArrowRight className="size-3 text-muted" aria-hidden="true" />
                        <span className="rounded-full bg-head px-2.5 py-1 text-ink-soft">
                          {STEP_EYEBROW[s.kind]}
                        </span>
                      </span>
                    ))}
                  </div>
                ) : null}
                <Button
                  size="sm"
                  variant={inUse ? 'outline' : 'primary'}
                  className="mt-auto self-start"
                  onClick={() => {
                    onUse(t)
                    setOpen(false)
                  }}
                >
                  {inUse ? 'Already added · Open' : 'Use template'}
                </Button>
              </li>
            )
          })}
          <li>
            <button
              type="button"
              onClick={() => {
                onBlank()
                setOpen(false)
              }}
              className="flex size-full min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line-strong p-4 text-center text-ink-soft transition-colors hover:border-brand-btn hover:text-brand-btn focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
            >
              <Plus className="size-6" aria-hidden="true" />
              <span className="text-[0.9375rem] font-semibold">Start from scratch</span>
              <span className="text-[0.8125rem]">Pick your own trigger and steps</span>
            </button>
          </li>
        </ul>
      </DialogContent>
    </Dialog>
  )
}
