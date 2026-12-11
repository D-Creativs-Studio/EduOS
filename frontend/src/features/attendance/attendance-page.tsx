import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  Card,
  CardHeader,
  CardRow,
  FilterChips,
  PageHeader,
  Pill,
  StatGrid,
  StatTile,
  EmptyState,
  TableCard,
  Td,
  Th,
  Tr,
} from '@/components/app/kit'
import type { PillTone } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { LEVEL_WEEK, REGISTERS } from './data'
import type { ClassRegister, RegisterState } from './data'

type Filter = 'all' | 'none' | 'late' | 'low'

const FILTERS: {
  id: Filter
  label: string
  test: (c: ClassRegister) => boolean
}[] = [
  { id: 'all', label: 'All classes', test: () => true },
  { id: 'none', label: 'Not marked', test: (c) => c.state === 'none' },
  { id: 'late', label: 'Marked late', test: (c) => c.state === 'late' },
  { id: 'low', label: 'Below 90% this week', test: (c) => c.week < 90 },
]

const REG: Record<RegisterState, { label: string; tone: PillTone }> = {
  done: { label: 'Marked', tone: 'brand' },
  late: { label: 'Late', tone: 'amber' },
  none: { label: 'Not marked', tone: 'red' },
}

export function AttendancePage() {
  usePageTitle('Attendance')
  const notify = useNotify()
  const [filter, setFilter] = useState<Filter>('all')
  const [reminded, setReminded] = useState<Set<string>>(() => new Set())

  const rows = REGISTERS.filter(FILTERS.find((f) => f.id === filter)!.test)
  const unmarked = REGISTERS.filter((c) => c.state === 'none')
  const countOf = (f: Filter) =>
    f === 'all'
      ? 18
      : REGISTERS.filter(FILTERS.find((x) => x.id === f)!.test).length

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        title="Attendance"
        subtitle="Registers close at 9:00am each school day"
        actions={
          <>
            <Button variant="secondary">Tue, 8 Dec 2026</Button>
            <Button
              variant="secondary"
              onClick={() =>
                notify(
                  'Report on its way',
                  'We will email the attendance report as a PDF.',
                )
              }
            >
              Download report
            </Button>
            <Button asChild>
              <Link to="/app/attendance/take">Take a register</Link>
            </Button>
          </>
        }
      />

      <StatGrid>
        <StatTile
          label="Present today"
          value="94%"
          note="134 of 142 in marked registers"
          valueTone="brand"
        />
        <StatTile
          label="Registers marked"
          value="6 of 8"
          note="1 marked after 9:00am"
        />
        <StatTile
          label="This week"
          value="92%"
          note="Down from 94% last week"
          valueTone="warn"
        />
        <StatTile
          label="Classes below 90%"
          value="2"
          note="this week"
          valueTone="owe"
        />
      </StatGrid>

      <div className="flex flex-wrap items-start gap-5 phone:gap-4">
        <section className="flex min-w-0 flex-[3_1_37.5rem] flex-col gap-3.5">
          <FilterChips
            label="Filter classes"
            value={filter}
            onChange={setFilter}
            options={FILTERS.map((f) => ({
              id: f.id,
              label: f.label,
              count: countOf(f.id),
            }))}
          />
          {rows.length === 0 ? (
            <EmptyState
              illustration="search"
              title="No classes match"
              body="No class fits this filter today."
              action={
                <Button onClick={() => setFilter('all')}>
                  Show all classes
                </Button>
              }
            />
          ) : (
            <TableCard minWidth={720}>
              <thead>
                <tr>
                  <Th>Class</Th>
                  <Th>Register</Th>
                  <Th>Present today</Th>
                  <Th align="right">Absent</Th>
                  <Th align="right">Late</Th>
                  <Th>This week</Th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const pct =
                    c.state === 'none'
                      ? 0
                      : Math.round((c.present / c.enrolled) * 100)
                  return (
                    <Tr key={c.cls}>
                      <Td>
                        <Link
                          to={`/app/attendance/take?class=${encodeURIComponent(c.cls)}`}
                          className="font-semibold text-ink hover:text-brand-btn hover:underline"
                        >
                          {c.cls}
                        </Link>
                        <span className="block text-[0.8125rem] text-muted">
                          {c.teacher}
                        </span>
                      </Td>
                      <Td>
                        <Pill tone={REG[c.state].tone}>
                          {REG[c.state].label}
                          {c.markedAt ? ` · ${c.markedAt}` : ''}
                        </Pill>
                      </Td>
                      <Td>
                        <span className="flex items-center gap-2.5">
                          <Bar
                            value={pct}
                            className="w-[5.625rem]"
                            fill={pct < 90 ? 'bg-[#C08A1E]' : 'bg-brand-btn'}
                          />
                          <span className="whitespace-nowrap text-sm">
                            {c.state === 'none'
                              ? 'No register'
                              : `${c.present} of ${c.enrolled}`}
                          </span>
                        </span>
                      </Td>
                      <Td align="right">
                        {c.state === 'none' ? '–' : c.absent}
                      </Td>
                      <Td align="right">{c.state === 'none' ? '–' : c.late}</Td>
                      <Td
                        className={cn(
                          'font-semibold',
                          c.week < 90 ? 'text-owe' : 'text-ink',
                        )}
                      >
                        {c.week}%
                      </Td>
                    </Tr>
                  )
                })}
              </tbody>
            </TableCard>
          )}
        </section>

        <div className="flex min-w-0 flex-[2_1_20rem] flex-col gap-5 phone:gap-4">
          <Card>
            <CardHeader title="Not marked yet" />
            {unmarked.length === 0 ? (
              <EmptyState
                bare
                illustration="caught-up"
                title="All caught up"
                body="Every class has taken today’s register."
              />
            ) : null}
            {unmarked.map((c) => {
              const done = reminded.has(c.cls)
              return (
                <CardRow key={c.cls}>
                  <div>
                    <p className="text-[0.9375rem] font-semibold">{c.cls}</p>
                    <p className="text-[0.8125rem] text-muted">
                      {c.teacher} · form teacher
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={done}
                    onClick={() => {
                      setReminded((cur) => new Set(cur).add(c.cls))
                      notify(
                        'Reminder sent',
                        `${c.teacher} will get an SMS about ${c.cls}.`,
                      )
                    }}
                  >
                    {done ? 'Reminded' : 'Remind'}
                  </Button>
                </CardRow>
              )
            })}
          </Card>
          <Card className="gap-3.5">
            <h2 className="font-display text-xl text-ink">
              By level this week
            </h2>
            {LEVEL_WEEK.map(([name, v]) => (
              <div
                key={name}
                className="grid grid-cols-[3.5rem_minmax(0,1fr)_3rem] items-center gap-3 text-sm"
              >
                <span className="font-semibold">{name}</span>
                <Bar
                  value={v}
                  label={`${name} attendance this week`}
                  className="h-2.5"
                  fill={v < 90 ? 'bg-[#C08A1E]' : 'bg-brand-btn'}
                />
                <span className="text-right font-semibold">{v}%</span>
              </div>
            ))}
            <p className="text-[0.8125rem] text-muted">
              Bars below 90% show in amber.
            </p>
          </Card>
        </div>
      </div>
    </div>
  )
}
