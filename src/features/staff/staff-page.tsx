import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { ROLE_COUNTS, STAFF, STAFF_TOTAL } from './data'
import type { StaffGroup } from './data'
import { removeStaff, useStaff } from './store'

type Filter = 'all' | StaffGroup | 'invited'

const STATUS = {
  active: { label: 'Active', tone: 'text-brand-btn bg-brand-btn' },
  leave: { label: 'On leave to 12 Dec', tone: 'text-[#7A5200] bg-[#7A5200]' },
  invited: { label: 'Login sent · not signed in yet', tone: 'text-[#8A3A0A] bg-[#8A3A0A]' },
} as const

export function StaffPage() {
  usePageTitle('Staff')
  const notify = useNotify()
  const staff = useStaff()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<Filter>('all')
  const [resent, setResent] = useState<Set<string>>(() => new Set())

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
    <div className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        title="Staff"
        subtitle={`${STAFF_TOTAL + extra} staff · ${invited} yet to sign in`}
        actions={
          <>
            <Button variant="secondary">Upload staff list</Button>
            <Button asChild>
              <Link to="/app/staff/register">Register staff</Link>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
        {[
          { n: 2, label: 'Leadership' },
          { n: 4, label: 'Heads of department' },
          { n: ROLE_COUNTS.teacher, label: 'Teachers' },
          { n: ROLE_COUNTS.admin, label: 'Bursary' },
          { n: invited, label: 'Yet to sign in' },
        ].map((r) => (
          <div
            key={r.label}
            className="rounded-2xl border border-line bg-surface px-[1.125rem] py-4"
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
          { id: 'invited', label: 'Yet to sign in', count: invited },
        ]}
      />

      {shown.length === 0 ? (
        <EmptyState
          illustration="search"
          title={
            filter === 'invited'
              ? 'Everyone has signed in'
              : 'No staff in this group'
          }
          body={
            filter === 'invited'
              ? 'All registered staff have signed in and set their own password.'
              : 'Register staff and give them this role.'
          }
          action={
            <Button asChild>
              <Link to="/app/staff/register">Register staff</Link>
            </Button>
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
              <Tr key={s.id ?? s.name}>
                <Td>
                  <div className="flex items-center gap-3">
                    <Avatar name={s.name} />
                    <Link
                      to={`/app/staff/${s.id}`}
                      className="font-semibold text-ink underline-offset-4 hover:text-brand-btn hover:underline"
                    >
                      {s.name}
                    </Link>
                  </div>
                </Td>
                <Td>
                  <span className="whitespace-nowrap rounded-full bg-head px-2.5 py-1 text-[0.8125rem] font-semibold text-[#2F3B35]">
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
                            'Login details sent again',
                            `${s.name} · ${s.email ?? s.contact}`,
                          )
                        }}
                      >
                        {resent.has(s.name) ? 'Sent' : 'Resend login'}
                      </Button>
                    ) : null}
                    <RowMenu
                      label={`More actions for ${s.name}`}
                      actions={[
                        { label: 'View profile', onSelect: () => navigate(`/app/staff/${s.id}`) },
                        { label: 'Edit details', onSelect: () => navigate(`/app/staff/${s.id}/edit`) },
                        ...(s.status === 'invited'
                          ? [
                              {
                                label: 'Remove and cancel login',
                                danger: true,
                                onSelect: () => {
                                  removeStaff(s.id ?? s.name)
                                  notify('Removed', `${s.name} can no longer sign in.`)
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

    </div>
  )
}
