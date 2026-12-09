import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  Avatar,
  FilterChips,
  PageHeader,
  EmptyState,
  TableCard,
  Td,
  Th,
  Tr,
} from '@/components/app/kit'
import { RowMenu } from '@/components/app/row-menu'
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
import { SelectField } from '@/components/ui/select'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { ROLE_COUNTS, STAFF, STAFF_TOTAL } from './data'
import type { StaffGroup, StaffMember } from './data'

type Filter = 'all' | StaffGroup | 'invited'

const STATUS = {
  active: { label: 'Active', tone: 'text-brand-btn bg-brand-btn' },
  leave: { label: 'On leave to 12 Dec', tone: 'text-[#7A5200] bg-[#7A5200]' },
  invited: { label: 'Invite sent', tone: 'text-[#8A3A0A] bg-[#8A3A0A]' },
} as const

export function StaffPage() {
  usePageTitle('Staff')
  const notify = useNotify()
  const [staff, setStaff] = useState(STAFF)
  const [filter, setFilter] = useState<Filter>('all')
  const [resent, setResent] = useState<Set<string>>(() => new Set())
  const [inviting, setInviting] = useState(false)

  const invited = staff.filter((s) => s.status === 'invited').length
  const extra = staff.length - STAFF.length
  const shown = staff.filter(
    (s) =>
      filter === 'all' ||
      (filter === 'invited' ? s.status === 'invited' : s.group === filter),
  )

  const countFor = (f: Filter) =>
    f === 'all'
      ? STAFF_TOTAL + extra
      : f === 'invited'
        ? invited
        : ROLE_COUNTS[f] +
          staff.filter((s, i) => i >= STAFF.length && s.group === f).length

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Staff"
        subtitle={`${STAFF_TOTAL + extra} staff · ${invited} ${invited === 1 ? 'invite' : 'invites'} waiting`}
        actions={
          <>
            <Button variant="secondary">Upload staff list</Button>
            <Button onClick={() => setInviting(true)}>Invite staff</Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
        {[
          { n: 2, label: 'Leadership' },
          { n: 4, label: 'Heads of department' },
          { n: ROLE_COUNTS.teacher, label: 'Teachers' },
          { n: ROLE_COUNTS.admin, label: 'Bursary' },
          { n: invited, label: 'Invites waiting' },
        ].map((r) => (
          <div
            key={r.label}
            className="rounded-2xl border border-line bg-surface px-[18px] py-4"
          >
            <p className="font-display text-[1.75rem] tabular-nums">{r.n}</p>
            <p className="text-sm text-ink-soft">{r.label}</p>
          </div>
        ))}
      </div>

      <FilterChips
        label="Filter staff"
        value={filter}
        onChange={setFilter}
        options={[
          { id: 'all', label: 'All', count: countFor('all') },
          { id: 'lead', label: 'Leadership and HODs', count: countFor('lead') },
          { id: 'teacher', label: 'Teachers', count: countFor('teacher') },
          { id: 'admin', label: 'Admin and bursary', count: countFor('admin') },
          { id: 'invited', label: 'Invites waiting', count: invited },
        ]}
      />

      {shown.length === 0 ? (
        <EmptyState
          illustration="search"
          title={
            filter === 'invited'
              ? 'No invites waiting'
              : 'No staff in this group'
          }
          body={
            filter === 'invited'
              ? 'Everyone you invited has joined. Invite more staff any time.'
              : 'Invite staff and give them this role.'
          }
          action={
            <Button onClick={() => setInviting(true)}>Invite staff</Button>
          }
        />
      ) : (
        <TableCard minWidth={900}>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Role</Th>
              <Th>Classes and subjects</Th>
              <Th>Contact</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((s) => (
              <Tr key={s.name}>
                <Td>
                  <div className="flex items-center gap-3">
                    <Avatar name={s.name} />
                    <span className="font-semibold">{s.name}</span>
                  </div>
                </Td>
                <Td>
                  <span className="whitespace-nowrap rounded-full bg-head px-2.5 py-1 text-[13px] font-semibold text-[#2F3B35]">
                    {s.role}
                  </span>
                </Td>
                <Td
                  className={cn(
                    s.classes === 'Not assigned yet'
                      ? 'text-muted'
                      : 'text-[#2F3B35]',
                  )}
                >
                  {s.classes}
                </Td>
                <Td className="text-sm text-ink-soft">{s.contact}</Td>
                <Td>
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 bg-transparent text-sm font-semibold',
                      STATUS[s.status].tone.split(' ')[0],
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'size-2 rounded-full',
                        STATUS[s.status].tone.split(' ')[1],
                      )}
                    />
                    {STATUS[s.status].label}
                  </span>
                </Td>
                <Td align="right" className="whitespace-nowrap">
                  <div className="inline-flex items-center gap-2">
                    {s.status === 'invited' ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={resent.has(s.name)}
                        onClick={() => {
                          setResent((cur) => new Set(cur).add(s.name))
                          notify(
                            'Invite sent again',
                            `${s.name} · ${s.contact}`,
                          )
                        }}
                      >
                        {resent.has(s.name) ? 'Sent' : 'Resend'}
                      </Button>
                    ) : null}
                    <RowMenu
                      label={`More actions for ${s.name}`}
                      actions={[
                        { label: 'View profile', onSelect: () => {} },
                        { label: 'Change role', onSelect: () => {} },
                        { label: 'Assign classes', onSelect: () => {} },
                        ...(s.status === 'invited'
                          ? [
                              {
                                label: 'Cancel invite',
                                danger: true,
                                onSelect: () => {
                                  setStaff((cur) =>
                                    cur.filter((x) => x.name !== s.name),
                                  )
                                  notify('Invite cancelled', s.name)
                                },
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </TableCard>
      )}

      <InviteDialog
        open={inviting}
        onOpenChange={setInviting}
        onInvite={(member) => {
          setStaff((cur) => [...cur, member])
          notify(
            'Invite sent',
            `${member.name} will get a link at ${member.contact}.`,
          )
        }}
      />
    </div>
  )
}

const ROLES: { value: string; label: string; group: StaffGroup }[] = [
  { value: 'Teacher', label: 'Teacher', group: 'teacher' },
  { value: 'HOD', label: 'Head of department', group: 'lead' },
  { value: 'Bursar', label: 'Bursar', group: 'admin' },
  { value: 'Principal', label: 'Principal', group: 'lead' },
]

function InviteDialog({
  open,
  onOpenChange,
  onInvite,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onInvite: (member: StaffMember) => void
}) {
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [role, setRole] = useState('Teacher')
  const [errors, setErrors] = useState<Record<string, string>>({})

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Enter their name.'
    if (!/@|\d{7,}/.test(contact.replace(/\s/g, ''))) {
      next.contact = 'Enter an email address or phone number.'
    }
    setErrors(next)
    if (Object.keys(next).length) return
    const r = ROLES.find((x) => x.value === role)!
    onInvite({
      name: name.trim(),
      role: r.value,
      classes: 'Not assigned yet',
      contact: contact.trim(),
      status: 'invited',
      group: r.group,
    })
    setName('')
    setContact('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="animate-pop left-1/2 top-1/2 w-[min(92vw,460px)] -translate-x-1/2 -translate-y-1/2">
        <form onSubmit={submit} noValidate className="space-y-5">
          <div>
            <DialogTitle className="font-display text-2xl">
              Invite staff
            </DialogTitle>
            <DialogDescription className="mt-1 text-sm text-muted">
              They’ll get a link to set a password and join Grace Academy on
              EduOS.
            </DialogDescription>
          </div>
          <TextField
            label="Full name"
            placeholder="e.g. Mrs. Okonkwo"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={errors.name}
          />
          <TextField
            label="Email or phone"
            placeholder="name@school.ng or 0803…"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            error={errors.contact}
          />
          <SelectField
            label="Role"
            value={role}
            onValueChange={setRole}
            options={ROLES}
          />
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit">Send invite</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
