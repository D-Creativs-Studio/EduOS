import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Avatar, EmptyState, Pill } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { REGISTERS } from './data'

const ROSTER = [
  'Amarachi Obi',
  'Chinonso Eke',
  'David Nwachukwu',
  'Ebuka Okeke',
  'Favour Udeh',
  'Ginika Nwafor',
  'Ikenna Mba',
  'Jennifer Ani',
  'Kamsi Okoro',
  'Nneka Okoro',
  'Obinna Eze',
  'Uzoma Ibe',
]
/** Monday's register, already taken. */
const MONDAY_ABSENT = new Set(['David Nwachukwu', 'Uzoma Ibe'])
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const TODAY = 1

type Mark = 'P' | 'A' | '-'

export function TakeRegisterPage() {
  const notify = useNotify()
  const [params, setParams] = useSearchParams()
  const cls = REGISTERS.some((r) => r.cls === params.get('class'))
    ? params.get('class')!
    : 'JSS1 A'
  usePageTitle(`${cls} register`)

  const [absent, setAbsent] = useState<Set<string>>(() => new Set())
  // Classes with no register yet today start on the "not taken" screen.
  const [startedFor, setStartedFor] = useState<Set<string>>(() => new Set())
  const notTaken = REGISTERS.find((r) => r.cls === cls)?.state === 'none'
  const started = !notTaken || startedFor.has(cls)
  const [submitted, setSubmitted] = useState(false)
  const [editing, setEditing] = useState(false)
  const locked = submitted && !editing
  const present = ROSTER.length - absent.size
  const everyone = absent.size === 0

  function toggle(name: string) {
    if (locked) return
    setAbsent((cur) => {
      const next = new Set(cur)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  function switchClass(next: string) {
    setParams({ class: next }, { replace: true })
    setAbsent(new Set())
    setSubmitted(false)
    setEditing(false)
  }

  const sheet = ROSTER.map((name) => {
    const marks: Mark[] = [
      MONDAY_ABSENT.has(name) ? 'A' : 'P',
      submitted ? (absent.has(name) ? 'A' : 'P') : '-',
      '-',
      '-',
      '-',
    ]
    const taken = marks.filter((m) => m !== '-')
    return {
      name,
      marks,
      week: `${taken.filter((m) => m === 'P').length} / ${taken.length}`,
    }
  })
  const totals = DAYS.map((_, i) =>
    sheet[0].marks[i] === '-'
      ? '-'
      : String(sheet.filter((r) => r.marks[i] === 'P').length),
  )

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[0.9375rem] text-muted">
            Tuesday, 8 December 2026 · register closes 9:00am
          </p>
          <h1 className="mt-1.5 font-display text-[2rem] leading-[1.1] text-ink sm:text-[2.5rem]">
            {cls} register
          </h1>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <SelectField
            label="Class"
            className="w-48 [&>label]:sr-only"
            value={cls}
            onValueChange={switchClass}
            options={REGISTERS.map((r) => ({ value: r.cls, label: r.cls }))}
          />
          <Pill
            tone={locked ? 'brand' : 'amber'}
            className="px-3 py-1.5 text-sm"
          >
            {locked ? 'Submitted' : submitted ? 'Editing' : 'Not submitted yet'}
          </Pill>
        </div>
      </div>

      {!started ? (
        <EmptyState
          illustration="register"
          title="Register not taken yet"
          body="Tick the students who are here. It takes about a minute."
          action={
            <Button
              onClick={() => setStartedFor((cur) => new Set(cur).add(cls))}
            >
              Take register
            </Button>
          }
        />
      ) : (
        <div className="flex flex-wrap items-start gap-5 phone:gap-4">
          <section className="min-w-0 flex-[2_1_23.75rem] overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="flex items-center justify-between gap-3 border-b border-line-soft bg-[#FBFAF7] px-5 phone:px-4 py-4">
              <p className="text-[0.9375rem]" aria-live="polite">
                <strong className="font-display text-[1.375rem]">{present}</strong>{' '}
                <span className="text-ink-soft">
                  of {ROSTER.length} present
                </span>{' '}
                ·{' '}
                <span className="font-semibold text-owe">
                  {absent.size} absent
                </span>
              </p>
              <Button
                size="sm"
                variant="outline"
                disabled={locked}
                onClick={() =>
                  setAbsent(everyone ? new Set(ROSTER) : new Set())
                }
              >
                {everyone ? 'Untick all' : 'Tick all'}
              </Button>
            </div>
            <p className="px-5 phone:px-4 pb-1 pt-2.5 text-[0.8125rem] text-muted">
              Everyone starts ticked. Untick anyone who is absent.
            </p>
            <ul className="px-3 pb-3 pt-1">
              {ROSTER.map((name) => {
                const off = absent.has(name)
                return (
                  <li key={name}>
                    <label
                      className={cn(
                        'flex min-h-12 cursor-pointer items-center gap-3.5 rounded-[0.625rem] px-2 py-2',
                        off && 'bg-[#FDF1EF]',
                        locked && 'cursor-default',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={!off}
                        disabled={locked}
                        onChange={() => toggle(name)}
                        className="size-6 shrink-0 cursor-pointer accent-[var(--brand-btn)] disabled:cursor-default"
                      />
                      <Avatar name={name} size="sm" />
                      <span
                        className={cn(
                          'flex-1 text-base font-medium',
                          off ? 'text-[#7A3426]' : 'text-ink',
                        )}
                      >
                        {name}
                      </span>
                      {off ? (
                        <span className="text-[0.8125rem] font-semibold text-owe">
                          Absent
                        </span>
                      ) : null}
                    </label>
                  </li>
                )
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft bg-[#FBFAF7] px-5 phone:px-4 py-3.5">
              <span className="text-sm text-ink-soft">
                {locked
                  ? 'Submitted at 8:02am. You can edit until 9:00am.'
                  : 'Parents of absent students are told if Absence alert is on.'}
              </span>
              <Button
                onClick={() => {
                  if (locked) {
                    setEditing(true)
                    return
                  }
                  setSubmitted(true)
                  setEditing(false)
                  notify(
                    editing ? 'Register updated' : 'Register submitted',
                    absent.size
                      ? `${absent.size} ${absent.size === 1 ? 'parent' : 'parents'} will get an absence SMS.`
                      : 'Everyone is in today.',
                  )
                }}
              >
                {locked
                  ? 'Edit register'
                  : submitted
                    ? 'Save changes'
                    : 'Submit register'}
              </Button>
            </div>
          </section>

          <section className="min-w-0 flex-[3_1_32.5rem] overflow-hidden rounded-2xl border border-line bg-surface">
            <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line-soft px-5 phone:px-4 py-4">
              <div>
                <h2 className="font-display text-xl text-ink">
                  Attendance sheet · Week 9
                </h2>
                <p className="mt-0.5 text-[0.8125rem] text-muted">
                  Fills itself from the register. Stored in EduOS.
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => notify('Download started', `${cls} week 9.xlsx`)}
              >
                Download .xlsx
              </Button>
            </div>
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[32.5rem] border-collapse text-sm">
                <thead>
                  <tr>
                    <th
                      scope="col"
                      className="border border-line bg-head px-3 py-2.5 text-left font-semibold"
                    >
                      Student
                    </th>
                    {DAYS.map((d, i) => (
                      <th
                        key={d}
                        scope="col"
                        className={cn(
                          'w-16 border border-line px-2 py-2.5 text-center font-semibold',
                          i === TODAY
                            ? 'bg-brand-btn text-white'
                            : 'bg-head text-[#2F3B35]',
                        )}
                      >
                        {i === TODAY ? `${d} · today` : d}
                      </th>
                    ))}
                    <th
                      scope="col"
                      className="w-[4.375rem] border border-line bg-head px-2 py-2.5 text-center font-semibold"
                    >
                      Week
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sheet.map((row) => (
                    <tr key={row.name}>
                      <th
                        scope="row"
                        className="whitespace-nowrap border border-line px-3 py-2 text-left font-normal"
                      >
                        {row.name}
                      </th>
                      {row.marks.map((m, i) => (
                        <td
                          key={i}
                          className={cn(
                            'border border-line p-2 text-center font-bold',
                            m === 'A'
                              ? 'text-owe'
                              : m === 'P'
                                ? 'text-brand-btn'
                                : 'text-[#B5AE9F]',
                            i === TODAY
                              ? submitted
                                ? m === 'A'
                                  ? 'bg-[#FBE3DF]'
                                  : 'bg-[#EEF6F0]'
                                : 'bg-[#FFFBEF]'
                              : m === 'A'
                                ? 'bg-[#FDF1EF]'
                                : 'bg-surface',
                          )}
                        >
                          {m === '-' ? '–' : m}
                        </td>
                      ))}
                      <td className="border border-line p-2 text-center text-ink-soft">
                        {row.week}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-canvas font-semibold">
                    <th
                      scope="row"
                      className="border border-line px-3 py-2.5 text-left"
                    >
                      Present
                    </th>
                    {totals.map((t, i) => (
                      <td
                        key={i}
                        className="border border-line px-2 py-2.5 text-center"
                      >
                        {t === '-' ? '–' : t}
                      </td>
                    ))}
                    <td className="border border-line" />
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="border-t border-line-soft px-5 phone:px-4 py-3 text-[0.8125rem] text-muted">
              P present · A absent · dash means not taken yet. The admin sees
              the same data on the Attendance page.
            </p>
          </section>
        </div>
      )}
    </div>
  )
}
