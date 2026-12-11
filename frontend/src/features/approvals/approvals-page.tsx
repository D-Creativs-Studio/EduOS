import { Check } from 'lucide-react'
import { useId, useState } from 'react'
import { EmptyState, FilterChips, PageHeader, Pill } from '@/components/app/kit'
import type { PillTone } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { APPROVAL_ITEMS } from './data'
import type { Approval, ApprovalStatus, ApprovalType } from './data'

const TYPE_TONE: Record<ApprovalType, string> = {
  Results: 'bg-[#E6ECF7] text-[#1E3A6E]',
  Leave: 'bg-[#FBF1D6] text-[#7A5200]',
  Discount: 'bg-[#FBE6D6] text-[#8A3A0A]',
  Admission: 'bg-brand-soft text-brand-btn',
}

const STATUS: Record<ApprovalStatus, { label: string; tone: PillTone }> = {
  waiting: { label: 'Waiting on you', tone: 'amber' },
  approved: { label: 'Approved', tone: 'brand' },
  rejected: { label: 'Rejected or sent back', tone: 'red' },
}

function TypeTag({ type }: { type: ApprovalType }) {
  return (
    <span
      className={cn(
        'whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold',
        TYPE_TONE[type],
      )}
    >
      {type}
    </span>
  )
}

export function ApprovalsPage() {
  usePageTitle('Approvals')
  const notify = useNotify()
  const noteId = useId()
  const [tab, setTab] = useState<ApprovalStatus>('waiting')
  const [items, setItems] = useState<Approval[]>(APPROVAL_ITEMS)
  const [selectedId, setSelectedId] = useState<string | null>('r1')
  const [note, setNote] = useState('')

  const list = items.filter((a) => a.status === tab)
  const current = list.find((a) => a.id === selectedId) ?? list[0]
  const count = (s: ApprovalStatus) =>
    items.filter((a) => a.status === s).length

  function decide(status: ApprovalStatus, verb: string) {
    if (!current) return
    const by = note.trim()
      ? `You · ${verb} today · “${note.trim()}”`
      : `You · ${verb} today`
    setItems((cur) =>
      cur.map((a) =>
        a.id === current.id
          ? {
              ...a,
              status,
              chain: [
                ...a.chain.slice(0, -1),
                [a.chain[a.chain.length - 1][0], by],
              ],
            }
          : a,
      ),
    )
    setSelectedId(null)
    setNote('')
    notify(
      `${current.title} ${verb}`,
      note.trim() ? 'Your note was sent with the decision.' : undefined,
    )
  }

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        title="Approvals"
        subtitle="Everything waiting for a decision from you"
        actions={
          <FilterChips
            label="Approval status"
            value={tab}
            onChange={(v) => {
              setTab(v)
              setSelectedId(null)
            }}
            options={(['waiting', 'approved', 'rejected'] as const).map(
              (s) => ({
                id: s,
                label: STATUS[s].label,
                count: count(s),
              }),
            )}
          />
        }
      />

      {list.length === 0 ? (
        tab === 'waiting' ? (
          <EmptyState
            illustration="caught-up"
            title="All caught up"
            body="Nothing is waiting for you. New requests show up here."
            action={
              <Button onClick={() => setTab('approved')}>View approved</Button>
            }
          />
        ) : (
          <EmptyState
            illustration="caught-up"
            title={
              tab === 'approved'
                ? 'Nothing approved yet'
                : 'Nothing rejected or sent back'
            }
            body="Decisions you make show up here."
            action={
              <Button variant="secondary" onClick={() => setTab('waiting')}>
                Back to waiting
              </Button>
            }
          />
        )
      ) : (
        <div className="flex flex-wrap items-start gap-5 phone:gap-4">
          <section
            aria-label={STATUS[tab].label}
            className="min-w-0 flex-[2_1_23.75rem] overflow-hidden rounded-2xl border border-line bg-surface"
          >
            {list.map((a) => {
              const on = current?.id === a.id
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setSelectedId(a.id)
                    setNote('')
                  }}
                  className={cn(
                    'flex w-full items-start gap-3.5 border-b border-line-soft px-5 phone:px-4 py-4 text-left text-ink last:border-b-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-btn/20',
                    on
                      ? 'bg-brand-soft/60 shadow-[inset_0.25rem_0_0_var(--brand-btn)]'
                      : 'bg-surface hover:bg-canvas',
                  )}
                >
                  <TypeTag type={a.type} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold">
                      {a.title}
                    </span>
                    <span className="mt-0.5 block text-[0.8125rem] text-muted">
                      {a.meta}
                    </span>
                  </span>
                  <span className="whitespace-nowrap text-[0.8125rem] text-muted">
                    {a.when}
                  </span>
                </button>
              )
            })}
          </section>

          {current ? (
            <section
              aria-labelledby="approval-title"
              className="flex min-w-0 flex-[3_1_32.5rem] flex-col gap-5 phone:gap-4 rounded-2xl border border-line bg-surface px-7 phone:px-4 py-6 phone:py-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <TypeTag type={current.type} />
                  <h2
                    id="approval-title"
                    className="mt-2.5 font-display text-[1.625rem] text-ink"
                  >
                    {current.title}
                  </h2>
                  <p className="mt-1 text-[0.9375rem] text-ink-soft">
                    {current.meta}
                  </p>
                </div>
                <Pill tone={STATUS[current.status].tone}>
                  {STATUS[current.status].label}
                </Pill>
              </div>

              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {current.facts.map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-canvas px-4 py-3.5">
                    <dt className="text-[0.8125rem] text-muted">{k}</dt>
                    <dd className="mt-1 text-[1.0625rem] font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>

              <div>
                <h3 className="mb-2.5 text-base font-semibold">
                  Approval chain
                </h3>
                <ol className="flex flex-col">
                  {current.chain.map(([who, what], i) => {
                    const pending =
                      i === current.chain.length - 1 &&
                      current.status === 'waiting'
                    return (
                      <li key={i} className="flex gap-3.5">
                        <span className="flex flex-col items-center">
                          <span
                            className={cn(
                              'grid size-7 shrink-0 place-items-center rounded-full text-[0.8125rem] font-bold',
                              pending
                                ? 'border-2 border-alert bg-surface text-[#8A3A0A]'
                                : 'bg-brand-btn text-white',
                            )}
                          >
                            {pending ? (
                              i + 1
                            ) : (
                              <Check
                                className="size-3.5"
                                strokeWidth={3}
                                aria-label="Done"
                              />
                            )}
                          </span>
                          {i < current.chain.length - 1 ? (
                            <span
                              aria-hidden="true"
                              className="min-h-3.5 w-0.5 flex-1 bg-line"
                            />
                          ) : null}
                        </span>
                        <span className="pb-3.5">
                          <span className="block text-[0.9375rem] font-semibold">
                            {who}
                          </span>
                          <span className="block text-[0.8125rem] text-muted">
                            {what}
                          </span>
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </div>

              {current.status === 'waiting' ? (
                <div className="flex flex-col gap-3 border-t border-line-soft pt-4">
                  <label htmlFor={noteId} className="text-[0.9375rem] font-medium">
                    Note{' '}
                    <span className="font-normal text-muted">
                      (optional, sent with your decision)
                    </span>
                  </label>
                  <textarea
                    id={noteId}
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="resize-y rounded-[0.625rem] border border-line-strong px-3.5 py-3 text-[0.9375rem] outline-none focus:border-brand-btn focus:ring-4 focus:ring-brand-btn/15"
                  />
                  <div className="flex flex-wrap justify-end gap-2.5">
                    <Button
                      variant="secondary"
                      className="text-owe"
                      onClick={() => decide('rejected', 'rejected')}
                    >
                      Reject
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => decide('rejected', 'sent back')}
                    >
                      Send back
                    </Button>
                    <Button onClick={() => decide('approved', 'approved')}>
                      {current.approveLabel}
                    </Button>
                  </div>
                </div>
              ) : null}
            </section>
          ) : (
            <div className="min-w-0 flex-[3_1_32.5rem]">
              <EmptyState
                illustration="caught-up"
                title="Pick a request"
                body="Choose one from the list to see the details."
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
}
