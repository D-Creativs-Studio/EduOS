import { Clock, Zap } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { WorkflowIcon } from '@/components/workflow-icon'
import { STARTER_WORKFLOWS } from '@/lib/workflows'
import { cn } from '@/lib/utils'
import { useOnboarding } from '../state'
import { StepActions, StepHeader } from '../step-header'

export function WorkflowsStep() {
  const { state, activeWorkflows, setWorkflow, markWorkflowsReviewed } =
    useOnboarding()
  const navigate = useNavigate()

  function finish() {
    markWorkflowsReviewed()
    navigate('/onboarding/ready')
  }

  return (
    <div>
      <StepHeader
        eyebrow="Step 4 · Starter workflows"
        title="Switch on what matters now"
        description="Five ready-made workflows come with every school, all switched off. Turn on what you need — you can fine-tune wording and timing later."
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-ink-soft" aria-live="polite">
          <span className="font-semibold tabular-nums text-ink">
            {activeWorkflows}
          </span>{' '}
          of {STARTER_WORKFLOWS.length} switched on
        </p>
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <Clock className="size-3.5" aria-hidden="true" />
          Parent messages send 7am–8pm WAT
        </p>
      </div>

      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        {STARTER_WORKFLOWS.map((workflow) => {
          const on = Boolean(state.workflows[workflow.id])
          return (
            <li
              key={workflow.id}
              onClick={() => setWorkflow(workflow.id, !on)}
              title={workflow.summary}
              className={cn(
                'flex cursor-pointer items-center gap-3.5 px-4 py-3 transition-colors short:py-2.5',
                on ? 'bg-primary-soft/40' : 'hover:bg-canvas/70',
              )}
            >
              <span
                className={cn(
                  'grid size-9 shrink-0 place-items-center rounded-lg transition-colors',
                  on ? 'bg-primary text-white' : 'bg-canvas text-ink-soft',
                )}
              >
                <WorkflowIcon icon={workflow.icon} className="size-4" />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold text-ink">
                    {workflow.name}
                  </span>
                  {workflow.recommended ? (
                    <Badge tone="accent" className="shrink-0">
                      Recommended
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted">
                  {on ? (
                    <span className="truncate text-primary">
                      {workflow.actions.join(' → ')}
                    </span>
                  ) : (
                    <>
                      <Zap className="size-3 shrink-0 text-accent" aria-hidden="true" />
                      <span className="truncate">{workflow.trigger}</span>
                    </>
                  )}
                </p>
              </div>

              <Switch
                checked={on}
                onCheckedChange={(value) => setWorkflow(workflow.id, value)}
                aria-label={workflow.name}
                aria-description={workflow.summary}
                onClick={(event) => event.stopPropagation()}
              />
            </li>
          )
        })}
      </ul>

      <StepActions
        backTo="/onboarding/session"
        onContinue={finish}
        continueLabel={activeWorkflows ? 'Continue' : 'Continue without'}
        extra={
          activeWorkflows ? null : (
            <span className="hidden px-2 text-xs text-muted sm:inline">
              You can switch these on later
            </span>
          )
        }
      />
    </div>
  )
}
