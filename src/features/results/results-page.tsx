import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  EmptyState,
  PageHeader,
  Pill,
  TableCard,
  Td,
  Th,
  Tr,
} from '@/components/app/kit'
import type { PillTone } from '@/components/app/kit'
import { NoteDialog } from '@/components/app/note-dialog'
import { useNotify } from '@/components/app/toast'
import { VerificationGate } from '@/components/app/verification-lock'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { BROADSHEET, BROADSHEET_SUBJECTS, CLASS_RESULTS } from './data'
import type { Stage } from './data'

const STAGE: Record<
  Stage,
  { label: string; tone: PillTone; bar: string; note: string }
> = {
  draft: {
    label: 'Draft',
    tone: 'grey',
    bar: 'border-t-[#B5AE9F]',
    note: 'Teachers are still entering scores',
  },
  submitted: {
    label: 'With HOD',
    tone: 'grey',
    bar: 'border-t-[#1E3A6E]',
    note: 'Waiting for the HOD to approve',
  },
  waiting: {
    label: 'Waiting on you',
    tone: 'amber',
    bar: 'border-t-alert',
    note: 'All subjects in · approved by HOD Mr. Okafor yesterday',
  },
  published: {
    label: 'Published',
    tone: 'brand',
    bar: 'border-t-brand-btn',
    note: 'Published to parents',
  },
}
const ORDER: Stage[] = ['draft', 'submitted', 'waiting', 'published']

export function ResultsPage() {
  usePageTitle('Results')
  const notify = useNotify()
  const [selected, setSelected] = useState('SS2 Science')
  const [stages, setStages] = useState<Record<string, Stage>>(() =>
    Object.fromEntries(CLASS_RESULTS.map((r) => [r.cls, r.stage])),
  )
  const [sendBack, setSendBack] = useState(false)

  const current = CLASS_RESULTS.find((r) => r.cls === selected)!
  const stage = stages[selected]
  const count = (s: Stage) =>
    Object.values(stages).filter((v) => v === s).length
  const waiting = CLASS_RESULTS.filter((r) => stages[r.cls] === 'waiting')

  function publish(classes: string[]) {
    setStages((cur) => ({
      ...cur,
      ...Object.fromEntries(classes.map((c) => [c, 'published' as Stage])),
    }))
    notify(
      classes.length === 1
        ? `${classes[0]} published`
        : `${classes.length} classes published`,
      'Parents can now see report cards in the parent portal.',
    )
  }

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        title="Results"
        subtitle="First term 2026/27 · teacher submits, HOD approves, principal publishes"
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to="/app/results/template">Report card template</Link>
            </Button>
            <VerificationGate variant="primary" label="Publish all approved">
              <Button
                disabled={waiting.length === 0}
                onClick={() => publish(waiting.map((r) => r.cls))}
              >
                Publish all approved
              </Button>
            </VerificationGate>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
        {ORDER.map((s) => (
          <div
            key={s}
            className={cn(
              'rounded-2xl border border-line border-t-4 bg-surface px-[1.125rem] py-4',
              STAGE[s].bar,
            )}
          >
            <p className="font-display text-[1.75rem] tabular-nums">
              {count(s)}
            </p>
            <p className="text-sm text-ink-soft">{STAGE[s].label}</p>
          </div>
        ))}
        <div className="rounded-2xl border border-line border-t-4 border-t-ink bg-surface px-[1.125rem] py-4">
          <p className="font-display text-[1.75rem] tabular-nums">18</p>
          <p className="text-sm text-ink-soft">Classes in total</p>
        </div>
      </div>

      <div className="flex flex-wrap items-start gap-5 phone:gap-4">
        <TableCard minWidth={380} className="min-w-0 flex-[2_1_26.25rem]">
          <thead>
            <tr>
              <Th>Class</Th>
              <Th>Subjects in</Th>
              <Th>Stage</Th>
            </tr>
          </thead>
          <tbody>
            {CLASS_RESULTS.map((r) => {
              const on = r.cls === selected
              return (
                <Tr key={r.cls} className={on ? 'bg-brand-soft/60' : undefined}>
                  <td className="p-0">
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSelected(r.cls)}
                      className="min-h-12 w-full px-5 phone:px-4 py-3.5 text-left text-[0.9375rem] font-semibold text-ink hover:text-brand-btn focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-brand-btn/20"
                    >
                      {r.cls}
                    </button>
                  </td>
                  <Td>
                    <span className="flex items-center gap-2.5">
                      <Bar
                        value={(r.subjectsIn / r.subjects) * 100}
                        className="h-1.5 w-[4.375rem]"
                      />
                      <span className="text-sm text-ink-soft">
                        {r.subjectsIn} of {r.subjects}
                      </span>
                    </span>
                  </Td>
                  <Td>
                    <Pill tone={STAGE[stages[r.cls]].tone}>
                      {STAGE[stages[r.cls]].label}
                    </Pill>
                  </Td>
                </Tr>
              )
            })}
          </tbody>
        </TableCard>

        <section
          aria-labelledby="broadsheet-title"
          className="flex min-w-0 flex-[3_1_32.5rem] flex-col gap-3.5 rounded-2xl border border-line bg-surface px-6 phone:px-4 py-5 phone:py-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2
                id="broadsheet-title"
                className="font-display text-[1.375rem] text-ink"
              >
                {current.cls} broadsheet
              </h2>
              <p className="mt-1 text-sm text-muted">
                {stage === 'waiting'
                  ? `All ${current.subjects} subjects in · approved by HOD Mr. Okafor yesterday`
                  : STAGE[stage].note}
              </p>
            </div>
            <Pill tone={STAGE[stage].tone}>{STAGE[stage].label}</Pill>
          </div>
          {stage === 'draft' ? (
            <EmptyState
              bare
              illustration="results"
              title="No results this term"
              body="Scores show here once teachers submit them for approval."
              action={
                <Button
                  variant="secondary"
                  onClick={() =>
                    notify(
                      'Teachers reminded',
                      `${current.subjects - current.subjectsIn} subject teachers for ${current.cls} will get a reminder.`,
                    )
                  }
                >
                  Remind teachers
                </Button>
              }
            />
          ) : (
            <>
              <div className="relative overflow-x-auto rounded-xl border border-line-soft">
                <table className="w-full min-w-[35rem] border-collapse text-sm">
                  <thead>
                    <tr className="bg-canvas text-right text-xs text-ink-soft">
                      <th
                        scope="col"
                        className="px-3.5 py-2.5 text-left font-semibold"
                      >
                        Student
                      </th>
                      {BROADSHEET_SUBJECTS.map((s) => (
                        <th
                          key={s}
                          scope="col"
                          className="px-2 py-2.5 font-semibold"
                        >
                          {s}
                        </th>
                      ))}
                      <th scope="col" className="px-2 py-2.5 font-semibold">
                        Average
                      </th>
                      <th scope="col" className="px-3.5 py-2.5 font-semibold">
                        Position
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {BROADSHEET.map((s) => (
                      <tr
                        key={s.name}
                        className="border-t border-line-soft text-right tabular-nums"
                      >
                        <th
                          scope="row"
                          className="px-3.5 py-2.5 text-left font-medium"
                        >
                          {s.name}
                        </th>
                        {s.scores.map((v, i) => (
                          <td key={i} className="px-2 py-2.5">
                            {v}
                          </td>
                        ))}
                        <td className="px-2 py-2.5 font-bold">
                          {(
                            s.scores.reduce((a, b) => a + b, 0) /
                            s.scores.length
                          ).toFixed(1)}
                        </td>
                        <td className="px-3.5 py-2.5">{s.position}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-sm text-ink-soft">
                Showing 6 of 24 students. Scores out of 100: CA 40 + exam 60.
              </p>
            </>
          )}
          {stage === 'waiting' ? (
            <div className="flex flex-wrap justify-end gap-2.5 border-t border-line-soft pt-3.5">
              <Button variant="secondary" onClick={() => setSendBack(true)}>
                Send back with a note
              </Button>
              <VerificationGate variant="primary" label="Approve and publish">
                <Button onClick={() => publish([current.cls])}>
                  Approve and publish
                </Button>
              </VerificationGate>
            </div>
          ) : null}
          {stage === 'published' ? (
            <p
              role="status"
              className="rounded-[0.625rem] bg-brand-soft px-3.5 py-3 text-[0.9375rem] text-brand-btn"
            >
              Published. Parents can now see report cards in the parent portal.
            </p>
          ) : null}
        </section>
      </div>

      <NoteDialog
        open={sendBack}
        onOpenChange={setSendBack}
        title={`Send ${current.cls} back`}
        description="The HOD and subject teachers get your note and the broadsheet returns to draft."
        confirmLabel="Send back"
        onConfirm={() => {
          setStages((cur) => ({ ...cur, [current.cls]: 'draft' }))
          notify(`${current.cls} sent back`, 'Your note went to the HOD.')
        }}
      />
    </div>
  )
}
