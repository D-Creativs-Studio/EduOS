import { useSession } from '@/lib/session'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { EmptyState, FilterChips, PageHeader } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { TextField } from '@/components/ui/field'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { CLASSES, LEVELS, SUBJECTS } from './data'
import { countIn, useRoster } from './roster'
import type { ClassArm, ResultStatus } from './data'

const resultTone: Record<ResultStatus, string> = {
  Draft: 'text-muted',
  Submitted: 'text-[#1E3A6E]',
  'Waiting on you': 'text-owe',
  Published: 'text-brand-btn',
}

export function ClassesPage() {
  usePageTitle('Classes')
  const teacher = useSession().role === 'teacher'
  const navigate = useNavigate()
  const notify = useNotify()
  const [classes, setClasses] = useState(CLASSES)
  const [level, setLevel] = useState<string>('all')
  const [selected, setSelected] = useState('SS2 Science')
  const [adding, setAdding] = useState(false)

  // Student counts come from the class registers, so assigning updates them.
  const roster = useRoster()
  const counted = classes.map((c) => ({ ...c, students: countIn(roster, c.name) }))
  const shown = counted.filter((c) => level === 'all' || c.level === level)
  const detail = counted.find((c) => c.name === selected) ?? counted[0]
  const total = counted.reduce((n, c) => n + c.students, 0)

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        title="Classes"
        subtitle={`${classes.length} arms across ${LEVELS.length} levels · ${total} students`}
        actions={
          teacher ? undefined : <>
            <Button
              variant="secondary"
              onClick={() =>
                notify(
                  'Promotion opens at the end of Third term',
                  'You’ll move each class up a level in one step.',
                )
              }
            >
              Promote students
            </Button>
            <Button onClick={() => setAdding(true)}>Add class</Button>
          </>
        }
      />

      <FilterChips
        label="Filter by level"
        value={level}
        onChange={setLevel}
        options={[
          { id: 'all', label: 'All', count: classes.length },
          ...LEVELS.map((l) => ({
            id: l,
            label: l,
            count: classes.filter((c) => c.level === l).length,
          })),
        ]}
      />

      <div className="grid items-start gap-5 phone:gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)]">
        {shown.length === 0 ? (
          <EmptyState
            illustration="students"
            title="No classes at this level"
            body="Add a class, then import its students by hand or from a CSV."
            action={
              teacher ? undefined : <Button onClick={() => setAdding(true)}>Add a class</Button>
            }
          />
        ) : null}
        <div className="grid gap-3.5 sm:grid-cols-2">
          {shown.map((c) => (
            <ClassCard
              key={c.name}
              arm={c}
              selected={c.name === detail.name}
              onSelect={() => setSelected(c.name)}
              showFees={!teacher}
            />
          ))}
        </div>

        <aside
          aria-label="Selected class"
          className="flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-surface px-6 phone:px-4 py-5 phone:py-4 xl:sticky xl:top-24"
        >
          <div>
            <p className="text-[0.8125rem] font-bold uppercase tracking-[0.12em] text-muted">
              Selected class
            </p>
            <h2 className="mt-1.5 font-display text-[1.75rem]">
              {detail.name}
            </h2>
            <p className="mt-1 text-[0.9375rem] text-ink-soft">
              {detail.students} students · Form teacher {detail.teacher}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              onClick={() =>
                navigate(`/app/classes/${encodeURIComponent(detail.name)}`)
              }
            >
              Open register
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/app/results')}
            >
              Results
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate('/app/messages')}
            >
              Message parents
            </Button>
          </div>
          <div>
            <p className="mb-1.5 text-base font-semibold">
              Subjects and teachers
            </p>
            <ul>
              {SUBJECTS.map((s) => (
                <li
                  key={s.subject}
                  className="flex justify-between gap-3 border-t border-line-soft py-2.5 text-[0.9375rem]"
                >
                  <span>{s.subject}</span>
                  <span className={s.teacher ? 'text-ink-soft' : 'text-owe'}>
                    {s.teacher ?? 'No teacher yet'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <AddClassDialog
        open={adding}
        onOpenChange={setAdding}
        onAdd={(arm) => {
          setClasses((current) => [...current, arm])
          setSelected(arm.name)
          notify(`${arm.name} added`, `${arm.teacher} is the form teacher.`)
        }}
      />
    </div>
  )
}

function ClassCard({
  arm,
  selected,
  onSelect,
  showFees = true,
}: {
  arm: ClassArm
  selected: boolean
  onSelect: () => void
  /** Fees are the bursar's and the admin's, not a teacher's. */
  showFees?: boolean
}) {
  const unmarked = arm.today === 'Not marked'
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'flex flex-col gap-3 rounded-2xl bg-surface px-5 phone:px-4 py-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20',
        selected
          ? 'border-2 border-brand-btn'
          : 'border border-line hover:border-line-strong',
      )}
    >
      <span className="flex w-full items-baseline justify-between gap-2">
        <span className="font-display text-[1.4rem]">{arm.name}</span>
        <span className="text-sm text-muted">{arm.students} students</span>
      </span>
      <span className="text-sm text-ink-soft">Form teacher: {arm.teacher}</span>
      <span className={cn('grid w-full gap-2 text-[0.8125rem]', showFees ? 'grid-cols-3' : 'grid-cols-2')}>
        <span>
          <span className="block text-muted">Today</span>
          <span
            className={cn(
              'block text-[0.9375rem] font-bold',
              unmarked ? 'text-owe' : 'text-brand-btn',
            )}
          >
            {arm.today}
          </span>
        </span>
        {showFees ? (
          <span>
            <span className="block text-muted">Fees paid</span>
            <span className="block text-[0.9375rem] font-bold">{arm.feesPaid}</span>
          </span>
        ) : null}
        <span>
          <span className="block text-muted">Results</span>
          <span
            className={cn(
              'block text-[0.9375rem] font-bold',
              resultTone[arm.results],
            )}
          >
            {/* "Waiting on you" is the admin's to approve. */}
            {!showFees && arm.results === 'Waiting on you' ? 'With the admin' : arm.results}
          </span>
        </span>
      </span>
    </button>
  )
}

function AddClassDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdd: (arm: ClassArm) => void
}) {
  const [name, setName] = useState('')
  const [teacher, setTeacher] = useState('')
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const clean = name.trim().replace(/\s+/g, ' ')
    const level = clean.split(' ')[0]?.toUpperCase()
    if (!LEVELS.includes(level as (typeof LEVELS)[number])) {
      setError(`Start with a level: ${LEVELS.join(', ')}.`)
      return
    }
    onAdd({
      name: clean.replace(/^\S+/, level),
      level,
      teacher: teacher.trim() || 'Not assigned',
      students: 0,
      today: 'Not marked',
      feesPaid: '—',
      results: 'Draft',
    })
    setName('')
    setTeacher('')
    setError('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="animate-pop left-1/2 top-1/2 w-[min(92vw,27.5rem)] -translate-x-1/2 -translate-y-1/2">
        <form onSubmit={submit} noValidate className="space-y-5 phone:space-y-4">
          <div>
            <DialogTitle className="font-display text-2xl">
              Add a class
            </DialogTitle>
            <DialogDescription className="mt-1 text-sm text-muted">
              You can add students and subjects once it’s created.
            </DialogDescription>
          </div>
          <TextField
            label="Class name"
            placeholder="e.g. JSS1 D or SS2 Arts"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setError('')
            }}
            error={error}
          />
          <TextField
            label="Form teacher"
            optional
            placeholder="e.g. Mrs. Okonkwo"
            value={teacher}
            onChange={(event) => setTeacher(event.target.value)}
          />
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit">Add class</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
