import { useSession } from '@/lib/session'
import * as Checkbox from '@radix-ui/react-checkbox'
import { Check, Minus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Avatar,
  EmptyState,
  PageHeader,
  Pill,
  SearchField,
  TableCard,
  Td,
  Th,
  Tr,
} from '@/components/app/kit'
import type { PillTone } from '@/components/app/kit'
import { RowMenu } from '@/components/app/row-menu'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { SelectField } from '@/components/ui/select'
import { useRoster } from '@/features/classes/roster'
import { usePageTitle } from '@/lib/use-page-title'
import { CLASSES } from '@/features/classes/data'
import { cleanInput, looksLikeAttack } from '@/lib/safe-input'
import { STUDENTS, STUDENT_TOTALS } from './data'
import type { FeeStatus, Student } from './data'

type Filter = 'all' | 'owing' | 'nophone' | 'low' | 'new'
type Sort = 'name' | 'class' | 'score' | 'attendance'

const FILTERS: { id: Filter; label: string; test: (s: Student) => boolean }[] =
  [
    { id: 'all', label: 'All', test: () => true },
    { id: 'owing', label: 'Owing fees', test: (s) => s.fee !== 'paid' },
    { id: 'nophone', label: 'No parent phone', test: (s) => !s.phone },
    {
      id: 'low',
      label: 'Attendance below 85%',
      test: (s) => s.attendance < 85,
    },
    { id: 'new', label: 'New this term', test: (s) => Boolean(s.newThisTerm) },
  ]

const FEE: Record<FeeStatus, { label: string; tone: PillTone }> = {
  paid: { label: 'Paid', tone: 'brand' },
  part: { label: 'Part paid', tone: 'amber' },
  owing: { label: 'Owing', tone: 'red' },
}

const SORTS: { value: Sort; label: string }[] = [
  { value: 'name', label: 'Sort: Name' },
  { value: 'class', label: 'Sort: Class' },
  { value: 'score', label: 'Sort: Term score' },
  { value: 'attendance', label: 'Sort: Attendance' },
]

export function StudentsPage() {
  usePageTitle('Students')
  // Teachers see their students' learning, not what their families owe.
  const teacher = useSession().role === 'teacher'
  const navigate = useNavigate()
  const notify = useNotify()
  const [params, setParams] = useSearchParams()
  // The search can arrive in the link (?q=…): clean it the same way as typing.
  const rawQuery = cleanInput(params.get('q') ?? '', 100)
  const query = looksLikeAttack(rawQuery) ? '' : rawQuery
  const [filter, setFilter] = useState<Filter>('all')
  const [cls, setCls] = useState('all')
  const [sort, setSort] = useState<Sort>('name')
  const [picked, setPicked] = useState<Set<string>>(() => new Set())

  // Class comes from the class registers (students can be moved there).
  const roster = useRoster()
  const students = useMemo(
    () => STUDENTS.map((s) => ({ ...s, cls: roster.find((p) => p.id === s.id)?.cls ?? s.cls })),
    [roster],
  )
  const classes = [...new Set(students.map((s) => s.cls).filter(Boolean))].sort()

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const test = FILTERS.find((f) => f.id === filter)!.test
    return students.filter(
      (s) =>
        test(s) &&
        (cls === 'all' || s.cls === cls) &&
        (!q ||
          s.name.toLowerCase().includes(q) ||
          s.parent.toLowerCase().includes(q) ||
          (s.phone ?? '').replace(/\s/g, '').includes(q.replace(/\s/g, ''))),
    ).sort((a, b) => {
      if (sort === 'class')
        return a.cls.localeCompare(b.cls) || a.name.localeCompare(b.name)
      if (sort === 'score') return b.score - a.score
      if (sort === 'attendance') return b.attendance - a.attendance
      return a.name.localeCompare(b.name)
    })
  }, [query, filter, cls, sort, students])

  const allPicked = rows.length > 0 && rows.every((r) => picked.has(r.id))
  const somePicked = rows.some((r) => picked.has(r.id))
  const narrowed = filter !== 'all' || cls !== 'all' || query

  function toggle(id: string, on: boolean) {
    setPicked((cur) => {
      const next = new Set(cur)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  }

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        title="Students"
        subtitle={`${STUDENT_TOTALS.all} students in ${CLASSES.length} classes · First term 2026/27`}
        actions={
          <>
            <SelectField
              label="Show"
              className="w-full sm:w-60 [&>label]:sr-only"
              value={filter}
              onValueChange={(v) => setFilter(v as Filter)}
              options={FILTERS.filter((f) => !teacher || f.id !== 'owing').map((f) => ({
                value: f.id,
                label: `${f.id === 'all' ? 'All students' : f.label} · ${STUDENT_TOTALS[f.id]}`,
              }))}
            />
            {teacher ? null : (
              <>
                <Button variant="secondary">Import CSV</Button>
                <Button>Add student</Button>
              </>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-end gap-3">
        <div className="flex flex-wrap gap-2.5">
          <SelectField
            label="Class"
            className="w-44 [&>label]:sr-only"
            value={cls}
            onValueChange={setCls}
            options={[
              { value: 'all', label: 'All classes' },
              ...classes.map((c) => ({ value: c, label: c })),
            ]}
          />
          <SelectField
            label="Sort"
            className="w-48 [&>label]:sr-only"
            value={sort}
            onValueChange={(v) => setSort(v as Sort)}
            options={SORTS}
          />
        </div>
      </div>

      {query ? (
        <div className="-mt-2 flex flex-wrap items-center gap-3">
          <SearchField
            label="Search students"
            value={query}
            onChange={(e) => {
              const v = e.target.value
              setParams(v ? { q: v } : {}, { replace: true })
            }}
            className="max-w-sm flex-1"
          />
          <button
            type="button"
            onClick={() => setParams({}, { replace: true })}
            className="text-sm font-semibold text-brand-btn hover:underline"
          >
            Clear search
          </button>
        </div>
      ) : null}

      {picked.size > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-brand-deep px-4 py-2.5 text-white"
        >
          <span className="text-sm font-semibold">{picked.size} selected</span>
          <div className="flex gap-2">
            <Button
              size="sm"
              className="bg-white text-brand-deep hover:bg-white/90"
              onClick={() => {
                notify(
                  'Message ready',
                  `Writing to ${picked.size} ${picked.size === 1 ? 'parent' : 'parents'}.`,
                )
                navigate('/app/messages')
              }}
            >
              Message parents
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-white hover:bg-white/10"
              onClick={() => setPicked(new Set())}
            >
              Clear
            </Button>
          </div>
        </div>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        {rows.length > 0 ? (
          <TableCard minWidth={900} className="rounded-none border-0">
            <thead>
              <tr>
                <Th className="w-9">
                  <Tick
                    label="Select all"
                    checked={
                      allPicked ? true : somePicked ? 'indeterminate' : false
                    }
                    onChange={(on) =>
                      setPicked((cur) => {
                        const next = new Set(cur)
                        rows.forEach((r) =>
                          on ? next.add(r.id) : next.delete(r.id),
                        )
                        return next
                      })
                    }
                  />
                </Th>
                <Th>Student</Th>
                <Th>Class</Th>
                <Th>Parent</Th>
                {teacher ? null : <Th>Fees</Th>}
                <Th>Attendance</Th>
                <Th>Term score</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <Tr
                  key={s.id}
                  className={picked.has(s.id) ? 'bg-brand-soft/60' : undefined}
                >
                  <Td>
                    <Tick
                      label={`Select ${s.name}`}
                      checked={picked.has(s.id)}
                      onChange={(on) => toggle(s.id, on)}
                    />
                  </Td>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={s.name} />
                      <span>
                        <Link
                          to={`/app/students/${s.id}`}
                          className="block font-semibold text-ink hover:text-brand-btn hover:underline"
                        >
                          {s.name}
                        </Link>
                        <span className="block text-[0.8125rem] text-muted">
                          NLIN [NLIN]
                        </span>
                      </span>
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap">{s.cls || <span className="text-warning">No class yet</span>}</Td>
                  <Td>
                    <span className="block">{s.parent}</span>
                    <span
                      className={
                        s.phone
                          ? 'block text-[0.8125rem] text-muted'
                          : 'block text-[0.8125rem] text-owe'
                      }
                    >
                      {s.phone ?? 'No phone on file'}
                    </span>
                  </Td>
                  {teacher ? null : (
                    <Td>
                      <Pill tone={FEE[s.fee].tone}>{FEE[s.fee].label}</Pill>
                    </Td>
                  )}
                  <Td
                    className={
                      s.attendance < 85 ? 'font-semibold text-owe' : undefined
                    }
                  >
                    {s.attendance}%
                  </Td>
                  <Td className="font-semibold tabular-nums">
                    {s.score.toFixed(1)}
                  </Td>
                  <Td align="right">
                    <RowMenu
                      label={`More actions for ${s.name}`}
                      actions={[
                        {
                          label: 'Open timeline',
                          onSelect: () => navigate(`/app/students/${s.id}`),
                        },
                        {
                          label: 'Message parent',
                          onSelect: () => navigate('/app/messages'),
                        },
                        ...(s.fee !== 'paid' && !teacher
                          ? [
                              {
                                label: 'Record a payment',
                                onSelect: () => navigate('/app/fees?record=1'),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableCard>
        ) : null}
        {rows.length === 0 ? (
          <EmptyState
            bare
            illustration="search"
            title="No matches found"
            body="Check the spelling or search by NLIN, class or phone number."
            action={
              <Button
                onClick={() => {
                  setParams({}, { replace: true })
                  setFilter('all')
                  setCls('all')
                }}
              >
                {query ? 'Clear search' : 'Clear filters'}
              </Button>
            }
          />
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft px-5 phone:px-4 py-3.5 text-sm text-ink-soft">
          <span>
            Showing {rows.length ? 1 : 0} to {rows.length} of{' '}
            {narrowed ? rows.length : STUDENT_TOTALS.all}
          </span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled>
              Previous
            </Button>
            <Button size="sm" variant="secondary" disabled={!!narrowed}>
              Next
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}

function Tick({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean | 'indeterminate'
  onChange: (on: boolean) => void
}) {
  return (
    <Checkbox.Root
      aria-label={label}
      checked={checked}
      onCheckedChange={(v) => onChange(v === true)}
      className="grid size-[1.125rem] place-items-center rounded-[0.3125rem] border-2 border-line-strong bg-surface data-[state=checked]:border-brand-btn data-[state=checked]:bg-brand-btn data-[state=indeterminate]:border-brand-btn data-[state=indeterminate]:bg-brand-btn focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
    >
      <Checkbox.Indicator className="text-white">
        {checked === 'indeterminate' ? (
          <Minus className="size-3" strokeWidth={3.5} />
        ) : (
          <Check className="size-3" strokeWidth={3.5} />
        )}
      </Checkbox.Indicator>
    </Checkbox.Root>
  )
}
