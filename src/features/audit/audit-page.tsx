import { ChevronRight } from 'lucide-react'
import { Fragment, useState } from 'react'
import {
  Avatar,
  EmptyState,
  FilterChips,
  PageHeader,
  SearchField,
  TableCard,
  Td,
  Th,
  Tr,
} from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { useOnboarding } from '@/features/onboarding/state'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { AUDIT } from './data'
import type { AuditArea, AuditEntry } from './data'

type Filter = 'all' | AuditArea

const AREA: Record<AuditArea, string> = {
  Money: 'bg-[#FBF1D6] text-[#7A5200]',
  Results: 'bg-[#E6ECF7] text-[#1E3A6E]',
  People: 'bg-brand-soft text-brand-btn',
  Settings: 'bg-head text-ink-soft',
  Attendance: 'bg-[#FBE6D6] text-[#8A3A0A]',
}
const FILTERS: Filter[] = [
  'all',
  'Money',
  'Results',
  'People',
  'Attendance',
  'Settings',
]

export function AuditPage() {
  usePageTitle('Audit log')
  const notify = useNotify()
  const { state } = useOnboarding()
  const me = state.account.fullName || 'You'
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const entries: AuditEntry[] = AUDIT.map((a) => ({
    ...a,
    who: a.who.replace('{me}', me),
  }))
  const q = query.trim().toLowerCase()
  const rows = entries.filter(
    (a) =>
      (filter === 'all' || a.area === filter) &&
      (!q ||
        a.who.toLowerCase().includes(q) ||
        a.what.toLowerCase().includes(q)),
  )

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        title="Audit log"
        subtitle="Every change in EduOS, who made it and when. Entries can’t be edited or deleted."
        actions={
          <>
            <Button variant="secondary">Last 7 days</Button>
            <Button
              variant="secondary"
              onClick={() =>
                notify(
                  'Export started',
                  `${rows.length} entries · audit-log.csv`,
                )
              }
            >
              Export CSV
            </Button>
          </>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <FilterChips
          label="Filter by area"
          value={filter}
          onChange={setFilter}
          options={FILTERS.map((f) => ({
            id: f,
            label: f === 'all' ? 'All' : f,
            count: entries.filter((a) => f === 'all' || a.area === f).length,
          }))}
        />
        <SearchField
          label="Search by person or record"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-[0_1_18.75rem]"
        />
      </div>

      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        {rows.length > 0 ? (
          <TableCard minWidth={900} className="rounded-none border-0">
            <thead>
              <tr>
                <Th className="w-[8.125rem]">When</Th>
                <Th className="w-[13.125rem]">Who</Th>
                <Th>What happened</Th>
                <Th className="w-[7.5rem]">Area</Th>
                <Th className="w-[3.75rem]">
                  <span className="sr-only">Details</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const expanded = open === a.id
                return (
                  <Fragment key={a.id}>
                    <Tr className="align-top">
                      <Td className="whitespace-nowrap text-sm text-ink-soft">
                        <span className="block font-semibold text-ink">
                          {a.time}
                        </span>
                        <span className="text-xs">{a.day}</span>
                      </Td>
                      <Td>
                        <div className="flex items-center gap-2.5">
                          {a.who === 'EduOS' ? (
                            <span
                              aria-hidden="true"
                              className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-btn text-[0.6875rem] font-bold text-white"
                            >
                              EO
                            </span>
                          ) : (
                            <Avatar name={a.who} size="sm" />
                          )}
                          <span>
                            <span className="block text-sm font-semibold">
                              {a.who}
                            </span>
                            <span className="block text-xs text-muted">
                              {a.role}
                            </span>
                          </span>
                        </div>
                      </Td>
                      <Td>
                        <p>{a.what}</p>
                        {a.after ? (
                          <p className="mt-1 text-[0.8125rem] text-ink-soft">
                            {a.before ? (
                              <>
                                <del className="text-owe">{a.before}</del>{' '}
                                <span aria-hidden="true">→</span>{' '}
                                <span className="sr-only">changed to</span>
                              </>
                            ) : null}
                            <span className="font-semibold text-brand-btn">
                              {a.after}
                            </span>
                          </p>
                        ) : null}
                      </Td>
                      <Td>
                        <span
                          className={cn(
                            'whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold',
                            AREA[a.area],
                          )}
                        >
                          {a.area}
                        </span>
                      </Td>
                      <Td align="right">
                        <button
                          type="button"
                          aria-expanded={expanded}
                          aria-controls={`${a.id}-detail`}
                          aria-label={`Details for: ${a.what}`}
                          onClick={() => setOpen(expanded ? null : a.id)}
                          className="grid size-9 place-items-center rounded-lg border border-line bg-surface text-ink-soft hover:bg-canvas focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
                        >
                          <ChevronRight
                            className={cn(
                              'size-4 transition-transform',
                              expanded && 'rotate-90',
                            )}
                            aria-hidden="true"
                          />
                        </button>
                      </Td>
                    </Tr>
                    {expanded ? (
                      <tr id={`${a.id}-detail`} className="bg-canvas">
                        <td colSpan={5} className="px-5 phone:px-4 py-3.5">
                          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
                            <div>
                              <dt className="text-muted">Entry</dt>
                              <dd className="font-semibold tabular-nums">
                                {a.id}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted">When</dt>
                              <dd className="font-semibold">
                                {a.day}, {a.time} WAT
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted">Made from</dt>
                              <dd className="font-semibold">
                                {a.who === 'EduOS'
                                  ? 'Scheduled workflow'
                                  : 'EduOS web app'}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-muted">Can be undone</dt>
                              <dd className="font-semibold">
                                No. Make a new change instead.
                              </dd>
                            </div>
                          </dl>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )
              })}
            </tbody>
          </TableCard>
        ) : null}
        {rows.length === 0 ? (
          <EmptyState
            bare
            illustration="search"
            title="No matches found"
            body="Check the spelling, or search by a person’s name or what changed."
            action={
              <Button
                onClick={() => {
                  setQuery('')
                  setFilter('all')
                }}
              >
                {query ? 'Clear search' : 'Show all areas'}
              </Button>
            }
          />
        ) : null}
        <div className="flex flex-wrap justify-between gap-2.5 border-t border-line-soft px-5 phone:px-4 py-3.5 text-sm text-ink-soft">
          <span>Showing {rows.length} of 1,284 entries this term</span>
          <span>Kept for 7 years</span>
        </div>
      </section>
    </div>
  )
}
