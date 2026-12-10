import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState, PageHeader } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useOnboarding } from '@/features/onboarding/state'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { STARTER_WORKFLOWS, type StarterWorkflow } from '@/lib/workflows'
import { AutomationBuilder } from './builder'
import { TEMPLATE_FLOWS } from './data'
import {
  automationProblems,
  blankAutomation,
  fromTemplate,
  removeAutomation,
  saveAutomation,
  triggerSentence,
  useAutomations,
  type Automation,
} from './model'
import { TemplatesDialog } from './templates-dialog'

export function WorkflowsPage() {
  usePageTitle('Workflows')
  const notify = useNotify()
  const { state, setWorkflow } = useOnboarding()
  const stored = useAutomations()
  const school = state.account.schoolName || 'your school'

  // The school's automations: the ones saved here, plus any template that's
  // switched on (from onboarding or the dashboard) but not edited here yet.
  const list = useMemo(() => {
    const have = new Set(stored.map((a) => a.templateId).filter(Boolean))
    const live = STARTER_WORKFLOWS.filter((t) => state.workflows[t.id] && !have.has(t.id)).map(fromTemplate)
    return [...live, ...stored]
  }, [stored, state.workflows])

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const current = list.find((a) => a.id === selectedId) ?? list[0] ?? null

  const isOn = (a: Automation) => (a.templateId ? Boolean(state.workflows[a.templateId]) : a.on)
  const onCount = list.filter(isOn).length
  const statFor = (a: Automation) =>
    (a.templateId && TEMPLATE_FLOWS[a.templateId]?.stat) || 'Running · no runs yet'

  function toggle(a: Automation, v: boolean) {
    if (v && automationProblems(a).length) {
      setSelectedId(a.id)
      notify('Finish setting it up first', automationProblems(a)[0])
      return
    }
    if (a.templateId) setWorkflow(a.templateId, v)
    saveAutomation({ ...a, on: v })
    notify(`${a.name} ${v ? 'switched on' : 'switched off'}`)
  }

  function addTemplate(t: StarterWorkflow) {
    const existing = list.find((a) => a.templateId === t.id)
    if (existing) return setSelectedId(existing.id)
    const a = fromTemplate(t)
    saveAutomation(a)
    setSelectedId(a.id)
    notify(`${t.name} added`, 'Check the steps, then switch it on.')
  }

  function createBlank() {
    const a = blankAutomation()
    saveAutomation(a)
    setSelectedId(a.id)
  }

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        title="Workflows"
        subtitle={`${onCount} of ${list.length} switched on · parent messages send 7am to 8pm WAT`}
        actions={
          <>
            <TemplatesDialog
              added={new Set(list.map((a) => a.templateId).filter((x): x is string => Boolean(x)))}
              onUse={addTemplate}
              onBlank={createBlank}
            />
            <Button asChild variant="secondary">
              <Link to="/app/messages">Message history</Link>
            </Button>
            <Button onClick={createBlank}>
              <Plus className="size-4" aria-hidden="true" />
              New automation
            </Button>
          </>
        }
      />

      {list.length === 0 || !current ? (
        <EmptyState
          illustration="caught-up"
          title="No automations yet"
          body="Start from a template, or build your own from a trigger and a few steps."
          action={
            <>
              <TemplatesDialog added={new Set()} onUse={addTemplate} onBlank={createBlank} />
              <Button onClick={createBlank}>
                <Plus className="size-4" aria-hidden="true" />
                New automation
              </Button>
            </>
          }
        />
      ) : (
        <div className="grid items-start gap-5 phone:gap-4 lg:grid-cols-[minmax(16.25rem,1fr)_minmax(0,2.2fr)]">
          <section aria-labelledby="mine" className="flex min-w-0 flex-col gap-3">
            <h2 id="mine" className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
              Your automations · {list.length}
            </h2>
            <ul className="flex flex-col gap-2.5">
              {list.map((a) => {
                const selected = a.id === current.id
                const on = isOn(a)
                const draft = !a.trigger || !a.steps.length
                return (
                  <li
                    key={a.id}
                    className={cn(
                      'flex items-center gap-3 rounded-2xl bg-surface px-4 py-3.5',
                      selected ? 'border-2 border-brand-btn' : 'border border-line',
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedId(a.id)}
                      className="min-w-0 flex-1 rounded-md text-left text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
                    >
                      <span className="block truncate text-base font-semibold">{a.name || 'Untitled automation'}</span>
                      <span className={cn('mt-0.5 block truncate text-[0.8125rem]', draft ? 'text-owe' : 'text-ink-soft')}>
                        {draft
                          ? 'Draft · not set up yet'
                          : on
                            ? statFor(a)
                            : `Off · ${triggerSentence(a.trigger!)}`}
                      </span>
                    </button>
                    <Switch aria-label={a.name} checked={on} onCheckedChange={(v) => toggle(a, v)} />
                  </li>
                )
              })}
            </ul>
          </section>

          <AutomationBuilder
            key={current.id}
            automation={current}
            on={isOn(current)}
            stat={statFor(current)}
            school={school}
            onToggle={(v) => toggle(current, v)}
            onSave={(a) => saveAutomation({ ...a, on: isOn(current) })}
            onDelete={() => {
              if (current.templateId) setWorkflow(current.templateId, false)
              removeAutomation(current.id)
              setSelectedId(null)
              notify(`${current.name} deleted`, current.templateId ? 'You can add it again from Templates.' : undefined)
            }}
          />
        </div>
      )}
    </div>
  )
}
