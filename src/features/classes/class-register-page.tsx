import { ArrowLeft, Search, UserPlus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar, EmptyState, PageHeader } from '@/components/app/kit'
import { RowMenu } from '@/components/app/row-menu'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { SelectField } from '@/components/ui/select'
import { findStudent } from '@/features/students/data'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { CLASSES } from './data'
import { assignToClass, removeFromClass, useRoster } from './roster'
import type { Pupil } from './roster'

const matches = (p: Pupil, q: string) =>
  !q || `${p.name} ${p.parent}`.toLowerCase().includes(q.toLowerCase())

/** The students in one class, and the way to put students into it. */
export function ClassRegisterPage() {
  const { name = '' } = useParams()
  const cls = decodeURIComponent(name)
  const arm = CLASSES.find((c) => c.name === cls)
  usePageTitle(`${cls} register`)
  const navigate = useNavigate()
  const notify = useNotify()
  const roster = useRoster()
  const [query, setQuery] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [moving, setMoving] = useState<Pupil | null>(null)

  const members = useMemo(
    () => roster.filter((p) => p.cls === cls).sort((a, b) => a.name.localeCompare(b.name)),
    [roster, cls],
  )
  const shown = members.filter((p) => matches(p, query))
  const waiting = roster.filter((p) => !p.cls).length

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <div>
        <Link
          to="/app/classes"
          className="inline-flex items-center gap-1.5 text-[0.9375rem] font-medium text-brand-btn hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Classes
        </Link>
      </div>
      <PageHeader
        eyebrow="Class register"
        title={cls}
        subtitle={`${members.length} ${members.length === 1 ? 'student' : 'students'}${arm ? ` · Form teacher ${arm.teacher}` : ''}`}
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => navigate(`/app/attendance/take?class=${encodeURIComponent(cls)}`)}
            >
              Take attendance
            </Button>
            <Button onClick={() => setAssigning(true)}>
              <UserPlus className="size-4" aria-hidden="true" />
              Assign students
            </Button>
          </>
        }
      />

      {waiting > 0 ? (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-warning/25 bg-warning-soft px-4 py-3 text-[0.9375rem] text-warning">
          <strong className="font-semibold">
            {waiting} new {waiting === 1 ? 'admission is' : 'admissions are'} not in a class yet.
          </strong>
          <button
            type="button"
            onClick={() => setAssigning(true)}
            className="font-semibold underline underline-offset-4"
          >
            Assign them
          </button>
        </p>
      ) : null}

      {members.length === 0 ? (
        <EmptyState
          illustration="students"
          title="No students in this class yet"
          body="Assign new admissions, or move students in from another class."
          action={<Button onClick={() => setAssigning(true)}>Assign students</Button>}
        />
      ) : (
        <section aria-label={`Students in ${cls}`} className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="border-b border-line-soft p-3">
            <label className="flex min-h-11 items-center gap-2.5 rounded-[0.625rem] border border-line-strong bg-surface px-3.5 text-muted focus-within:border-brand-btn focus-within:ring-4 focus-within:ring-brand-btn/15">
              <Search className="size-4 shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label={`Search ${cls}`}
                placeholder={`Search ${members.length} students or parents`}
                className="min-w-0 flex-1 bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-muted"
              />
            </label>
          </div>
          {shown.length === 0 ? (
            <p className="px-5 py-8 text-center text-[0.9375rem] text-muted">No one in {cls} matches “{query}”.</p>
          ) : (
            <ol>
              {shown.map((p, i) => (
                <li
                  key={p.id}
                  className="flex items-center gap-3 border-t border-line-soft px-4 py-3 first:border-t-0 sm:px-5"
                >
                  <span className="w-6 shrink-0 text-right text-sm tabular-nums text-muted">{i + 1}</span>
                  <Avatar name={p.name} />
                  <div className="min-w-0 flex-1">
                    {findStudent(p.id) ? (
                      <Link
                        to={`/app/students/${p.id}`}
                        className="block truncate font-semibold text-ink hover:text-brand-btn hover:underline"
                      >
                        {p.name}
                      </Link>
                    ) : (
                      <p className="truncate font-semibold text-ink">{p.name}</p>
                    )}
                    <p className="truncate text-[0.8125rem] text-muted">
                      {p.parent}
                      {p.phone ? ` · ${p.phone}` : ' · no phone yet'}
                    </p>
                  </div>
                  <RowMenu
                    label={`More actions for ${p.name}`}
                    actions={[
                      { label: 'Move to another class', onSelect: () => setMoving(p) },
                      {
                        label: `Remove from ${cls}`,
                        danger: true,
                        onSelect: () => {
                          removeFromClass(p.id)
                          notify(`${p.name} removed from ${cls}`, 'They’re now waiting for a class.')
                        },
                      },
                    ]}
                  />
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      <AssignDialog
        open={assigning}
        onOpenChange={setAssigning}
        cls={cls}
        roster={roster}
        onAssign={(ids) => {
          assignToClass(ids, cls)
          notify(
            `${ids.length} ${ids.length === 1 ? 'student' : 'students'} added to ${cls}`,
            'Their parents see the new class on the parent portal.',
          )
        }}
      />
      <MoveDialog
        pupil={moving}
        from={cls}
        onOpenChange={(open) => !open && setMoving(null)}
        onMove={(to) => {
          if (!moving) return
          assignToClass([moving.id], to)
          notify(`${moving.name} moved to ${to}`, `No longer in ${cls}.`)
          setMoving(null)
        }}
      />
    </div>
  )
}

function AssignDialog({
  open,
  onOpenChange,
  cls,
  roster,
  onAssign,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  cls: string
  roster: Pupil[]
  onAssign: (ids: string[]) => void
}) {
  const [source, setSource] = useState('none')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string[]>([])

  const candidates = roster
    .filter((p) => p.cls !== cls)
    .filter((p) => (source === 'none' ? !p.cls : source === 'all' ? true : p.cls === source))
    .filter((p) => matches(p, query))
    .sort((a, b) => Number(Boolean(a.cls)) - Number(Boolean(b.cls)) || a.name.localeCompare(b.name))
  const moving = picked.filter((id) => roster.find((p) => p.id === id)?.cls).length
  const waiting = roster.filter((p) => !p.cls).length

  function close(next: boolean) {
    onOpenChange(next)
    if (!next) {
      setPicked([])
      setQuery('')
    }
  }

  const toggle = (id: string) =>
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="animate-pop left-1/2 top-1/2 flex max-h-[min(88dvh,42.5rem)] w-[min(94vw,32.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 phone:gap-3">
        <div>
          <DialogTitle className="font-display text-2xl">Assign students to {cls}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted">
            Pick new admissions, or move students in from another class.
          </DialogDescription>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_12.5rem]">
          <label className="flex min-h-11 items-center gap-2.5 rounded-[0.625rem] border border-line-strong bg-surface px-3.5 text-muted focus-within:border-brand-btn focus-within:ring-4 focus-within:ring-brand-btn/15">
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search students"
              placeholder="Search by name or parent"
              className="min-w-0 flex-1 bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-muted"
            />
          </label>
          <SelectField
            label="Show"
            className="[&>label]:sr-only"
            value={source}
            onValueChange={setSource}
            options={[
              { value: 'none', label: `Not in a class · ${waiting}` },
              { value: 'all', label: 'Everyone else' },
              ...CLASSES.filter((c) => c.name !== cls).map((c) => ({ value: c.name, label: `From ${c.name}` })),
            ]}
          />
        </div>

        <ul className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1" aria-label="Students you can assign">
          {candidates.length === 0 ? (
            <li className="py-8 text-center text-[0.9375rem] text-muted">
              {source === 'none' && !query
                ? 'Every student is in a class. Switch “Show” to move someone from another class.'
                : 'No students match.'}
            </li>
          ) : (
            candidates.map((p) => {
              const on = picked.includes(p.id)
              return (
                <li key={p.id}>
                  <label
                    className={cn(
                      'flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition-colors hover:bg-canvas',
                      on && 'bg-brand-soft hover:bg-brand-soft',
                    )}
                  >
                    <Checkbox checked={on} onCheckedChange={() => toggle(p.id)} aria-label={`Assign ${p.name}`} />
                    <Avatar name={p.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-ink">{p.name}</span>
                      <span className="block truncate text-[0.8125rem] text-muted">{p.parent}</span>
                    </span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
                        p.cls ? 'bg-head text-ink-soft' : 'bg-warning-soft text-warning',
                      )}
                    >
                      {p.cls || (
                        <>
                          New<span className="max-sm:hidden"> admission</span>
                        </>
                      )}
                    </span>
                  </label>
                </li>
              )
            })
          )}
        </ul>

        <div className="flex flex-col gap-3 border-t border-line-soft pt-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted" aria-live="polite">
            {picked.length === 0
              ? 'No one picked yet'
              : `${picked.length} picked${moving ? ` · ${moving} will leave their current class` : ''}`}
          </p>
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="button"
              disabled={picked.length === 0}
              onClick={() => {
                onAssign(picked)
                close(false)
              }}
            >
              {picked.length ? `Assign ${picked.length}` : 'Assign'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function MoveDialog({
  pupil,
  from,
  onOpenChange,
  onMove,
}: {
  pupil: Pupil | null
  from: string
  onOpenChange: (open: boolean) => void
  onMove: (to: string) => void
}) {
  const [to, setTo] = useState('')
  return (
    <Dialog
      open={Boolean(pupil)}
      onOpenChange={(open) => {
        onOpenChange(open)
        if (!open) setTo('')
      }}
    >
      <DialogContent className="animate-pop left-1/2 top-1/2 flex w-[min(92vw,26.25rem)] -translate-x-1/2 -translate-y-1/2 flex-col gap-4">
        <div>
          <DialogTitle className="font-display text-2xl">Move {pupil?.name}</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted">
            They leave {from} and join the class you pick.
          </DialogDescription>
        </div>
        <SelectField
          label="New class"
          placeholder="Pick a class"
          value={to}
          onValueChange={setTo}
          options={CLASSES.filter((c) => c.name !== from).map((c) => ({ value: c.name, label: c.name }))}
        />
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" disabled={!to} onClick={() => onMove(to)}>
            Move
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
