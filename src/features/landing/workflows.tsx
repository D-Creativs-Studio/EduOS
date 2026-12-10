import { Zap } from 'lucide-react'
import { useState, type CSSProperties } from 'react'
import { WorkflowIcon } from '@/components/workflow-icon'
import { STARTER_WORKFLOWS } from '@/lib/workflows'
import { cn } from '@/lib/utils'
import { Reveal, SectionHeading } from './primitives'

/**
 * The workflow templates from the product, shown as a live flow: pick one
 * on the left and watch a signal travel through its steps on the right.
 */
export function Workflows() {
  const [active, setActive] = useState(STARTER_WORKFLOWS[0].id)
  const wf = STARTER_WORKFLOWS.find((w) => w.id === active) ?? STARTER_WORKFLOWS[0]

  return (
    <section id="workflows" className="scroll-mt-24 py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeading
          title={
            <>
              Your school’s rules,{' '}
              <span className="italic text-brand-btn">running on their own.</span>
            </>
          }
          lead="Pick a ready-made workflow, change the wording and the waiting days, and switch it on. EduOS does the chasing so your staff can teach."
        />

        <Reveal className="mt-14">
          <div className="relative overflow-hidden rounded-[2rem] bg-[#08271c] p-3 text-[#f3efe4] shadow-panel sm:p-4">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0">
              <div className="absolute -right-32 -top-32 size-96 rounded-full bg-[#11603f] opacity-60 blur-[100px]" />
              <div className="absolute -bottom-40 -left-20 size-96 rounded-full bg-[#b55f35] opacity-20 blur-[110px]" />
              <div className="lp-grid absolute inset-0 opacity-70" />
            </div>

            <div className="relative grid gap-3 lg:grid-cols-[20rem_1fr]">
              {/* Template list */}
              <div
                role="tablist"
                aria-label="Workflow templates"
                aria-orientation="vertical"
                className="flex gap-2 overflow-x-auto p-1 lg:flex-col lg:overflow-visible"
              >
                {STARTER_WORKFLOWS.map((w) => {
                  const on = w.id === active
                  return (
                    <button
                      key={w.id}
                      type="button"
                      role="tab"
                      id={`wf-tab-${w.id}`}
                      aria-selected={on}
                      aria-controls="wf-panel"
                      onClick={() => setActive(w.id)}
                      className={cn(
                        'flex min-w-[15rem] items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-all lg:min-w-0',
                        on
                          ? 'border-white/20 bg-white/[0.1] shadow-[inset_0_1px_0_rgb(255_255_255/0.1)]'
                          : 'border-transparent hover:bg-white/[0.05]',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-9 shrink-0 place-items-center rounded-xl transition-colors',
                          on ? 'bg-[#f3efe4] text-[#08271c]' : 'bg-white/10 text-white/70',
                        )}
                      >
                        <WorkflowIcon icon={w.icon} className="size-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-white">
                          {w.name}
                        </span>
                        <span className="block truncate text-xs text-white/50">{w.trigger}</span>
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Flow */}
              <div
                id="wf-panel"
                role="tabpanel"
                aria-labelledby={`wf-tab-${wf.id}`}
                className="rounded-[1.5rem] border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm sm:p-8"
              >
                <div key={wf.id} className="animate-rise">
                  <p className="text-sm leading-relaxed text-white/70">{wf.summary}</p>

                  <div className="mt-8 flex flex-col items-stretch">
                    <FlowNode trigger label="When" text={wf.trigger} />
                    {wf.actions.map((a, i) => (
                      <div key={a} className="flex flex-col items-stretch">
                        <Connector delay={i * 0.6} />
                        <FlowNode label={`Step ${i + 1}`} text={a} last={i === wf.actions.length - 1} />
                      </div>
                    ))}
                  </div>

                  <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
                    <span className="inline-flex items-center gap-2 text-xs text-white/60">
                      <span className="relative flex size-2">
                        <span className="lp-ping absolute inline-flex size-full rounded-full bg-[#5cc996]" />
                        <span className="relative inline-flex size-2 rounded-full bg-[#5cc996]" />
                      </span>
                      Runs every day at 7:00am
                    </span>
                    {wf.recommended ? (
                      <span className="rounded-full bg-[#f3efe4]/10 px-3 py-1 text-xs font-semibold text-[#f0b48a]">
                        Most schools switch this on first
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

function FlowNode({
  text,
  label,
  trigger = false,
  last = false,
}: {
  text: string
  label: string
  trigger?: boolean
  last?: boolean
}) {
  return (
    <div
      className={cn(
        'mx-auto flex w-full max-w-md items-center gap-3 rounded-2xl border px-4 py-3',
        trigger
          ? 'border-[#f0b48a]/40 bg-[#b55f35]/15'
          : last
            ? 'border-[#5cc996]/40 bg-[#14523a]/40'
            : 'border-white/12 bg-white/[0.06]',
      )}
    >
      <span
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-lg',
          trigger ? 'bg-[#f0b48a] text-[#3a1a08]' : 'bg-white/10 text-white',
        )}
      >
        {trigger ? (
          <Zap className="size-4" aria-hidden="true" />
        ) : (
          <span className="size-1.5 rounded-full bg-current" />
        )}
      </span>
      <span>
        <span className="block text-[0.625rem] font-semibold uppercase tracking-[0.16em] text-white/45">
          {label}
        </span>
        <span className="block text-sm font-medium text-white">{text}</span>
      </span>
    </div>
  )
}

function Connector({ delay }: { delay: number }) {
  return (
    <div aria-hidden="true" className="relative mx-auto h-8 w-px overflow-hidden bg-white/15">
      <span
        className="lp-travel-y absolute left-1/2 h-3 w-[3px] -translate-x-1/2 rounded-full bg-[#7cf0b6] shadow-[0_0_10px_#7cf0b6]"
        style={{ '--lp-delay': `${delay}s` } as CSSProperties}
      />
    </div>
  )
}
