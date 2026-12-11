import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  Bell,
  Copy,
  Hourglass,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Trash2,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Pill } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { PLACEHOLDERS } from './data'
import {
  ACTIONS,
  AUDIENCES,
  CHANNELS,
  PEOPLE,
  STEP_EYEBROW,
  STEP_KINDS,
  TRIGGERS,
  automationProblems,
  newStep,
  stepProblem,
  stepSummary,
  triggerSentence,
  type ActionKind,
  type Audience,
  type Automation,
  type Channel,
  type Person,
  type Step,
  type StepKind,
  type TriggerKind,
} from './model'

const STEP_ICON: Record<StepKind, LucideIcon> = {
  message: MessageSquare,
  wait: Hourglass,
  approval: BadgeCheck,
  notify: Bell,
  action: Zap,
}

const box =
  'w-full rounded-[0.625rem] border border-line-strong bg-surface px-3 text-[0.9375rem] text-ink focus:border-brand-btn focus:outline-none focus:ring-4 focus:ring-brand-btn/15'

/** Edits one automation. Remount (key) per automation so the draft resets. */
export function AutomationBuilder({
  automation,
  on,
  stat,
  school,
  onToggle,
  onSave,
  onDelete,
}: {
  automation: Automation
  on: boolean
  stat: string
  school: string
  onToggle: (on: boolean) => void
  onSave: (a: Automation) => void
  onDelete: () => void
}) {
  const notify = useNotify()
  const [draft, setDraft] = useState(automation)
  const [openStep, setOpenStep] = useState<string | null>(null)
  const [showErrors, setShowErrors] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const dirty = JSON.stringify({ ...draft, on: 0 }) !== JSON.stringify({ ...automation, on: 0 })
  const problems = automationProblems(draft)
  const savedProblems = automationProblems(automation)

  function patch(p: Partial<Automation>) {
    setDraft((d) => ({ ...d, ...p }))
  }
  function setSteps(fn: (steps: Step[]) => Step[]) {
    setDraft((d) => ({ ...d, steps: fn(d.steps) }))
  }
  function insertStep(kind: StepKind, at: number) {
    const s = newStep(kind)
    setSteps((steps) => [...steps.slice(0, at), s, ...steps.slice(at)])
    setOpenStep(s.id)
  }
  function move(i: number, by: number) {
    setSteps((steps) => {
      const next = [...steps]
      const [s] = next.splice(i, 1)
      next.splice(i + by, 0, s)
      return next
    })
  }

  function save() {
    if (problems.length) {
      setShowErrors(true)
      return
    }
    onSave(draft)
    setShowErrors(false)
    setOpenStep(null)
    notify('Automation saved', on ? 'Changes apply from the next run.' : 'Switch it on when you’re ready.')
  }

  return (
    <section
      aria-label="Automation setup"
      className="flex min-w-0 flex-col gap-5 phone:gap-4 rounded-2xl border border-line bg-surface px-5 phone:px-4 py-5 phone:py-4 sm:px-7 sm:py-6"
    >
      {/* Name and on/off */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-[1_1_16.25rem]">
          <label htmlFor="automation-name" className="sr-only">
            Automation name
          </label>
          <input
            id="automation-name"
            value={draft.name}
            onChange={(e) => patch({ name: e.target.value })}
            className="-mx-2 w-[calc(100%+1rem)] rounded-lg border border-transparent bg-transparent px-2 py-0.5 font-display text-[1.625rem] leading-tight text-ink hover:border-line focus:border-brand-btn focus:outline-none focus:ring-4 focus:ring-brand-btn/15"
          />
          <p className="mt-1 text-[0.9375rem] text-ink-soft">{on ? stat : 'Switched off. Nothing sends until you turn it on.'}</p>
        </div>
        <label className="flex min-h-11 items-center gap-2.5 text-sm font-semibold text-ink">
          <Pill tone={on ? 'brand' : 'grey'}>{on ? 'On' : 'Off'}</Pill>
          <Switch
            aria-label={`${automation.name} on or off`}
            checked={on}
            onCheckedChange={(v) => {
              if (v && dirty) return notify('Save your changes first', 'Then switch it on.')
              if (v && savedProblems.length) return notify('Finish setting it up first', savedProblems[0])
              onToggle(v)
            }}
          />
        </label>
      </div>

      {/* Flow */}
      <ol className="flex flex-col">
        <li className="flex flex-col gap-3 rounded-xl border border-line bg-canvas px-4 py-4">
          <p className="text-xs font-bold uppercase tracking-[0.0938rem] text-alert">When</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="This starts when"
              placeholder="Choose what starts it"
              value={draft.trigger?.kind ?? ''}
              onValueChange={(k) => {
                const def = TRIGGERS[k as TriggerKind]
                patch({ trigger: { kind: k as TriggerKind, value: def.param?.initial } })
              }}
              options={Object.entries(TRIGGERS).map(([value, d]) => ({ value, label: d.label }))}
            />
            <SelectField
              label="For"
              value={draft.audience}
              onValueChange={(v) => patch({ audience: v as Audience })}
              options={AUDIENCES}
            />
          </div>
          {draft.trigger && TRIGGERS[draft.trigger.kind].param ? (
            <NumberRow
              label={TRIGGERS[draft.trigger.kind].param!.label}
              unit={TRIGGERS[draft.trigger.kind].param!.unit}
              min={TRIGGERS[draft.trigger.kind].param!.min}
              max={TRIGGERS[draft.trigger.kind].param!.max}
              value={draft.trigger.value ?? TRIGGERS[draft.trigger.kind].param!.initial}
              onChange={(n) => patch({ trigger: { ...draft.trigger!, value: n } })}
            />
          ) : null}
          {draft.trigger ? (
            <p className="text-[0.9375rem] font-semibold text-ink">{triggerSentence(draft.trigger)}</p>
          ) : null}
        </li>

        {draft.steps.map((s, i) => (
          <li key={s.id} className="flex flex-col">
            <Connector onAdd={(k) => insertStep(k, i)} label={`Add a step before step ${i + 1}`} />
            <StepCard
              step={s}
              index={i}
              count={draft.steps.length}
              open={openStep === s.id}
              showError={showErrors}
              school={school}
              onOpen={() => setOpenStep(openStep === s.id ? null : s.id)}
              onChange={(next) => setSteps((steps) => steps.map((x) => (x.id === s.id ? next : x)))}
              onMove={(by) => move(i, by)}
              onDuplicate={() => setSteps((steps) => [...steps.slice(0, i + 1), { ...s, id: newStep(s.kind).id }, ...steps.slice(i + 1)])}
              onRemove={() => setSteps((steps) => steps.filter((x) => x.id !== s.id))}
            />
          </li>
        ))}

        <li className="flex flex-col items-start">
          <span aria-hidden="true" className="ml-6 h-[1.125rem] w-0.5 bg-[#C9C2B4]" />
          <AddStepMenu onPick={(k) => insertStep(k, draft.steps.length)}>
            <button
              type="button"
              className={cn(
                'flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong px-4 text-[0.9375rem] font-semibold text-ink-soft transition-colors hover:border-brand-btn hover:text-brand-btn focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20 data-[state=open]:border-brand-btn data-[state=open]:text-brand-btn',
                draft.steps.length ? 'min-h-12' : 'min-h-24 flex-col gap-1',
              )}
            >
              <Plus className="size-5" aria-hidden="true" />
              {draft.steps.length ? 'Add a step' : 'Add the first step'}
              {draft.steps.length ? null : (
                <span className="text-[0.8125rem] font-normal text-muted">What should happen when this starts?</span>
              )}
            </button>
          </AddStepMenu>
        </li>
      </ol>

      {showErrors && problems.length ? (
        <div role="alert" className="rounded-xl border border-[#F3C9C2] bg-[#FDF1EF] px-4 py-3 text-sm text-[#8A1C12]">
          <p className="font-semibold">Fix these to save:</p>
          <ul className="mt-1 list-disc pl-5">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="text-[0.8125rem] text-muted">Parent messages only send between 7am and 8pm WAT. Anything later waits until morning.</p>

      {/* Footer */}
      <div className="flex flex-wrap items-center gap-2.5 border-t border-line-soft pt-4">
        <Button
          variant="ghost"
          className={cn(confirmDelete ? 'text-[#B42318]' : 'text-ink-soft')}
          onClick={() => {
            if (!confirmDelete) {
              setConfirmDelete(true)
              window.setTimeout(() => setConfirmDelete(false), 4000)
              return
            }
            onDelete()
          }}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          {confirmDelete ? 'Click again to delete' : 'Delete'}
        </Button>
        <div className="ml-auto flex flex-wrap gap-2.5">
          <Button
            variant="secondary"
            onClick={() =>
              problems.length
                ? (setShowErrors(true), undefined)
                : notify('Test sent to you', 'Each message went to your phone with sample names filled in.')
            }
          >
            Send a test
          </Button>
          <Button
            variant="secondary"
            disabled={!dirty}
            onClick={() => {
              setDraft(automation)
              setShowErrors(false)
            }}
          >
            Discard
          </Button>
          <Button disabled={!dirty} onClick={save}>
            Save
          </Button>
        </div>
      </div>
    </section>
  )
}

/* ---------- Steps ---------- */

function StepCard({
  step,
  index,
  count,
  open,
  showError,
  school,
  onOpen,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}: {
  step: Step
  index: number
  count: number
  open: boolean
  showError: boolean
  school: string
  onOpen: () => void
  onChange: (s: Step) => void
  onMove: (by: number) => void
  onDuplicate: () => void
  onRemove: () => void
}) {
  const Icon = STEP_ICON[step.kind]
  const problem = stepProblem(step)
  const flagged = showError && problem
  return (
    <div
      className={cn(
        'rounded-xl border bg-surface',
        open ? 'border-brand-btn shadow-[0_0_0_0.1875rem] shadow-brand-btn/10' : flagged ? 'border-[#E8A398]' : 'border-line',
      )}
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-btn">
          <Icon className="size-[1.125rem]" aria-hidden="true" />
        </span>
        <button
          type="button"
          onClick={onOpen}
          aria-expanded={open}
          className="min-w-0 flex-1 rounded-md text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
        >
          <span className="block text-xs font-bold uppercase tracking-[0.0938rem] text-brand-btn">
            {index + 1}. {STEP_EYEBROW[step.kind]}
          </span>
          <span className="mt-0.5 block text-base font-semibold text-ink sm:truncate">{stepSummary(step)}</span>
          {flagged ? <span className="block text-[0.8125rem] font-semibold text-[#B42318]">{problem}</span> : null}
        </button>
        <Button size="sm" variant="outline" onClick={onOpen} aria-label={`${open ? 'Close' : 'Edit'} step ${index + 1}`}>
          {open ? 'Done' : 'Edit'}
        </Button>
        <StepMenu
          label={`More for step ${index + 1}`}
          items={[
            { label: 'Move up', icon: ArrowUp, disabled: index === 0, onSelect: () => onMove(-1) },
            { label: 'Move down', icon: ArrowDown, disabled: index === count - 1, onSelect: () => onMove(1) },
            { label: 'Duplicate', icon: Copy, onSelect: onDuplicate },
            { label: 'Remove', icon: Trash2, danger: true, onSelect: onRemove },
          ]}
        />
      </div>
      {open ? (
        <div className="animate-fade border-t border-line-soft px-4 pb-4 pt-3.5">
          <StepEditor step={step} onChange={onChange} school={school} />
        </div>
      ) : null}
    </div>
  )
}

function StepEditor({ step, onChange, school }: { step: Step; onChange: (s: Step) => void; school: string }) {
  switch (step.kind) {
    case 'message':
      return <MessageEditor step={step} onChange={onChange} school={school} />
    case 'wait':
      return (
        <NumberRow
          label="Wait for"
          unit="days"
          min={1}
          max={60}
          value={step.days}
          onChange={(days) => onChange({ ...step, days })}
          hint="Then carry on to the next step."
        />
      )
    case 'approval':
      return (
        <div className="flex flex-col gap-2">
          <SelectField
            label="Who approves"
            value={step.who}
            onValueChange={(v) => onChange({ ...step, who: v as Person })}
            options={PEOPLE.filter((p) => p.value !== 'parent')}
          />
          <p className="text-[0.8125rem] text-muted">
            It shows in their Approvals. If they say no, the automation stops and whoever started it is told why.
          </p>
        </div>
      )
    case 'notify':
      return (
        <div className="flex flex-col gap-3">
          <SelectField
            label="Who to notify"
            value={step.to}
            onValueChange={(v) => onChange({ ...step, to: v as Person })}
            options={PEOPLE.filter((p) => p.value !== 'parent')}
          />
          <TextWithTokens
            label="Note"
            value={step.text}
            onChange={(text) => onChange({ ...step, text })}
            rows={2}
          />
        </div>
      )
    case 'action':
      return (
        <SelectField
          label="What EduOS does"
          value={step.action}
          onValueChange={(v) => onChange({ ...step, action: v as ActionKind })}
          options={ACTIONS}
        />
      )
  }
}

function MessageEditor({
  step,
  onChange,
  school,
}: {
  step: Extract<Step, { kind: 'message' }>
  onChange: (s: Step) => void
  school: string
}) {
  const len = step.text.length
  const toggle = (c: Channel) =>
    onChange({
      ...step,
      channels: step.channels.includes(c) ? step.channels.filter((x) => x !== c) : [...step.channels, c],
    })
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <SelectField
          label="Send to"
          value={step.to}
          onValueChange={(v) => onChange({ ...step, to: v as Person })}
          options={PEOPLE}
        />
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-ink">Send by</legend>
          <div className="flex flex-wrap gap-2">
            {CHANNELS.map((c) => {
              const on = step.channels.includes(c.value)
              return (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(c.value)}
                  className={cn(
                    'min-h-10 rounded-full border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20',
                    on ? 'border-brand-btn bg-brand-soft text-brand-btn' : 'border-line-strong bg-surface text-ink-soft hover:text-ink',
                  )}
                >
                  {on ? '✓ ' : ''}
                  {c.label}
                </button>
              )
            })}
          </div>
        </fieldset>
        <TextWithTokens
          label="Message"
          value={step.text}
          onChange={(text) => onChange({ ...step, text })}
          rows={4}
          meta={
            step.channels.includes('sms')
              ? `${len} characters · ${Math.max(1, Math.ceil(len / 160))} SMS per family`
              : `${len} characters`
          }
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="text-sm font-semibold text-ink">What they receive</p>
        <div className="rounded-[0.875rem] bg-[#E7F3E8] px-4 py-3.5 text-[0.9375rem] leading-relaxed text-ink">
          {step.text.trim() ? <Rendered text={step.text} school={school} /> : <span className="text-muted">Your message shows here.</span>}
        </div>
        <p className="text-[0.8125rem] text-muted">Highlighted words fill in for each family.</p>
      </div>
    </div>
  )
}

function Rendered({ text, school }: { text: string; school: string }) {
  return (
    <>
      {text.split(/(\[[^\]]+\])/).map((part, i) =>
        part === '[School]' ? (
          <span key={i}>{school}</span>
        ) : /^\[[^\]]+\]$/.test(part) ? (
          <mark key={i} className="rounded bg-surface/70 px-1 font-semibold text-brand-btn">
            {part.slice(1, -1)}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  )
}

function TextWithTokens({
  label,
  value,
  onChange,
  rows,
  meta,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  rows: number
  meta?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  function insert(token: string) {
    const el = ref.current
    const at = el ? el.selectionStart : value.length
    const end = el ? el.selectionEnd : value.length
    const text = `[${token}]`
    onChange(value.slice(0, at) + text + value.slice(end))
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(at + text.length, at + text.length)
    })
  }
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-ink">{label}</span>
        <textarea
          ref={ref}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn(box, 'resize-y py-2.5 leading-relaxed')}
        />
      </label>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[0.8125rem] text-muted">Insert:</span>
        {PLACEHOLDERS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => insert(p)}
            className="min-h-8 rounded-full bg-head px-2.5 text-[0.8125rem] font-semibold text-ink-soft hover:bg-brand-soft hover:text-brand-btn focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
          >
            {p}
          </button>
        ))}
        {meta ? <span className="ml-auto text-[0.8125rem] tabular-nums text-muted">{meta}</span> : null}
      </div>
    </div>
  )
}

/* ---------- Small parts ---------- */

function NumberRow({
  label,
  unit,
  min,
  max,
  value,
  onChange,
  hint,
}: {
  label: string
  unit: string
  min: number
  max: number
  value: number
  onChange: (n: number) => void
  hint?: string
}) {
  return (
    <label className="flex flex-wrap items-center gap-2.5 text-sm font-semibold text-ink">
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const n = e.target.valueAsNumber
          onChange(Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : min)
        }}
        className={cn(box, 'h-10 w-20 tabular-nums')}
      />
      <span className="font-normal text-ink-soft">{unit}</span>
      {hint ? <span className="w-full text-[0.8125rem] font-normal text-muted">{hint}</span> : null}
    </label>
  )
}

/** The line between two steps, with a "+" to insert one there. */
function Connector({ onAdd, label }: { onAdd: (k: StepKind) => void; label: string }) {
  return (
    <div className="relative flex h-7 items-center">
      <span aria-hidden="true" className="ml-6 h-full w-0.5 bg-[#C9C2B4]" />
      <AddStepMenu onPick={onAdd}>
        <button
          type="button"
          aria-label={label}
          className="absolute left-[0.9375rem] top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full border border-line-strong bg-surface text-muted opacity-70 transition hover:border-brand-btn hover:text-brand-btn hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20 data-[state=open]:opacity-100"
        >
          <Plus className="size-3" strokeWidth={3} aria-hidden="true" />
        </button>
      </AddStepMenu>
    </div>
  )
}

function AddStepMenu({ onPick, children }: { onPick: (k: StepKind) => void; children: ReactNode }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="z-50 w-64 rounded-xl border border-line bg-surface p-1.5 shadow-panel"
        >
          {STEP_KINDS.map((k) => {
            const Icon = STEP_ICON[k.kind]
            return (
              <DropdownMenu.Item
                key={k.kind}
                onSelect={() => onPick(k.kind)}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 outline-none data-[highlighted]:bg-canvas"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand-btn">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{k.label}</span>
                  <span className="block text-xs text-muted">{k.hint}</span>
                </span>
              </DropdownMenu.Item>
            )
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

function StepMenu({
  label,
  items,
}: {
  label: string
  items: { label: string; icon: LucideIcon; onSelect: () => void; disabled?: boolean; danger?: boolean }[]
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-ink-soft hover:bg-canvas focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20 data-[state=open]:bg-canvas"
        >
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-44 rounded-xl border border-line bg-surface p-1.5 shadow-panel">
          {items.map((it) => (
            <DropdownMenu.Item
              key={it.label}
              disabled={it.disabled}
              onSelect={it.onSelect}
              className={cn(
                'flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm outline-none data-[disabled]:cursor-default data-[disabled]:opacity-40 data-[highlighted]:bg-canvas',
                it.danger ? 'text-[#B42318]' : 'text-ink',
              )}
            >
              <it.icon className="size-4" aria-hidden="true" />
              {it.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
