import * as AlertDialog from '@radix-ui/react-alert-dialog'
import * as Tabs from '@radix-ui/react-tabs'
import { MessageCircle, Plus, Receipt } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { EmptyState } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { VerificationGate } from '@/components/app/verification-lock'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import {
  DEBTORS,
  DUE_DATE_LABEL,
  FEE_ITEMS,
  RECENT_PAYMENTS,
  TERM_LABEL,
  TERM_TOTALS,
  naira,
  nairaCompact,
} from './data'
import type { Debtor, Payment, PaymentMethod } from './data'
import { RecordPaymentDialog } from './record-payment-dialog'

type Filter = 'all' | 'none' | 'part' | 'over30'

const FILTERS: { id: Filter; label: string; test: (d: Debtor) => boolean }[] = [
  { id: 'all', label: 'All owing', test: () => true },
  { id: 'none', label: 'Paid nothing', test: (d) => d.status === 'none' },
  { id: 'part', label: 'Part paid', test: (d) => d.status === 'part' },
  { id: 'over30', label: 'Over 30 days', test: (d) => d.daysLate > 30 },
]

const brandButton =
  'bg-brand-btn text-white hover:bg-brand-deep focus-visible:ring-brand-btn/20'

let receiptSeq = 420

export function FeesPage() {
  usePageTitle('Fees')

  const [debtors, setDebtors] = useState(DEBTORS)
  const [payments, setPayments] = useState<Payment[]>(RECENT_PAYMENTS)
  const [recorded, setRecorded] = useState({ amount: 0, count: 0, cleared: 0 })
  const [filter, setFilter] = useState<Filter>('all')
  const [reminded, setReminded] = useState<Set<string>>(() => new Set())

  const [params, setParams] = useSearchParams()
  const [payOpen, setPayOpen] = useState(() => params.get('record') === '1')
  const [payFamily, setPayFamily] = useState<string | undefined>()
  const [itemsOpen, setItemsOpen] = useState(false)
  const notify = useNotify()
  const setToast = ({ title, body }: { title: string; body: string }) =>
    notify(title, body)

  // Other screens link here with ?record=1 to open the payment dialog.
  useEffect(() => {
    if (params.has('record')) setParams({}, { replace: true })
  }, [params, setParams])

  const shown = useMemo(
    () => debtors.filter(FILTERS.find((f) => f.id === filter)!.test),
    [debtors, filter],
  )
  const toRemind = shown.filter((d) => !reminded.has(d.id))

  const collected = TERM_TOTALS.collected + recorded.amount
  const outstanding = TERM_TOTALS.billed - collected
  const tiles = [
    {
      label: 'Billed this term',
      value: nairaCompact(TERM_TOTALS.billed),
      note: `${TERM_TOTALS.students} students · ${TERM_TOTALS.families} families`,
      tone: 'text-ink',
    },
    {
      label: 'Collected',
      value: nairaCompact(collected),
      note: `${Math.round((collected / TERM_TOTALS.billed) * 100)}% of billed`,
      tone: 'text-brand-btn',
    },
    {
      label: 'Outstanding',
      value: nairaCompact(outstanding),
      note: `${TERM_TOTALS.familiesOwing - recorded.cleared} families owing`,
      tone: 'text-[#A3300B]',
    },
    {
      label: 'Collected today',
      value: nairaCompact(TERM_TOTALS.collectedToday + recorded.amount),
      note: `${TERM_TOTALS.paymentsToday + recorded.count} payments`,
      tone: 'text-ink',
    },
  ]

  function remind(ids: string[]) {
    setReminded((current) => new Set([...current, ...ids]))
  }

  function openPayment(familyId?: string) {
    setPayFamily(familyId)
    setPayOpen(true)
  }

  function recordPayment({
    debtorId,
    amount,
    method,
  }: {
    debtorId: string
    amount: number
    method: PaymentMethod
  }) {
    const debtor = debtors.find((d) => d.id === debtorId)
    if (!debtor) return
    const receipt = `GA-2026-0${receiptSeq++}`
    const cleared = amount >= debtor.owing

    setDebtors((current) =>
      cleared
        ? current.filter((d) => d.id !== debtorId)
        : current.map((d) =>
            d.id === debtorId
              ? { ...d, owing: d.owing - amount, status: 'part' }
              : d,
          ),
    )
    setPayments((current) => [
      {
        id: receipt,
        family: debtor.family,
        method,
        amount,
        meta: `${method} · receipt ${receipt} · just now`,
      },
      ...current,
    ])
    setRecorded((current) => ({
      amount: current.amount + amount,
      count: current.count + 1,
      cleared: current.cleared + (cleared ? 1 : 0),
    }))
    setToast({
      title: `${naira(amount)} recorded`,
      body: cleared
        ? `${debtor.family} is fully paid · receipt ${receipt}`
        : `${debtor.family} now owes ${naira(debtor.owing - amount)} · receipt ${receipt}`,
    })
  }

  return (
    <>
      <div className="flex flex-col gap-6 phone:gap-4">
        {/* Title + actions */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[2rem] leading-tight text-ink sm:hidden sm:text-[2.4rem]">
              Fees
            </h1>
            <p className="mt-1 text-[0.9375rem] text-muted sm:mt-0">
              {TERM_LABEL} · due date was {DUE_DATE_LABEL}
            </p>
          </div>
          <div data-tour="page-actions" className="flex flex-wrap gap-2.5">
            <Button variant="secondary" onClick={() => setItemsOpen(true)}>
              Fee items
            </Button>

            <VerificationGate label="Send reminders">
              <AlertDialog.Root>
                <AlertDialog.Trigger asChild>
                  <Button variant="secondary" disabled={toRemind.length === 0}>
                    <MessageCircle className="size-4" aria-hidden="true" />
                    Send reminders
                  </Button>
                </AlertDialog.Trigger>
                <AlertDialog.Portal>
                  <AlertDialog.Overlay className="animate-fade fixed inset-0 z-50 bg-scrim/35 backdrop-blur-[0.125rem]" />
                  <AlertDialog.Content className="animate-pop fixed left-1/2 top-1/2 z-50 w-[min(92vw,27.5rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-surface p-6 phone:p-4 shadow-panel focus:outline-none">
                    <AlertDialog.Title className="font-display text-2xl text-ink">
                      Remind {toRemind.length}{' '}
                      {toRemind.length === 1 ? 'family' : 'families'}?
                    </AlertDialog.Title>
                    <AlertDialog.Description className="mt-2 text-sm leading-relaxed text-ink-soft">
                      Each family in “
                      {FILTERS.find((f) => f.id === filter)!.label}” gets a
                      WhatsApp message with their balance and how to pay. Messages
                      send between 7am and 8pm WAT.
                    </AlertDialog.Description>
                    <div className="mt-6 phone:mt-4 flex justify-end gap-2">
                      <AlertDialog.Cancel asChild>
                        <Button variant="secondary">Cancel</Button>
                      </AlertDialog.Cancel>
                      <AlertDialog.Action asChild>
                        <Button
                          className={brandButton}
                          onClick={() => {
                            remind(toRemind.map((d) => d.id))
                            setToast({
                              title: 'Reminders queued',
                              body: `${toRemind.length} WhatsApp ${toRemind.length === 1 ? 'message' : 'messages'} will go out shortly.`,
                            })
                          }}
                        >
                          Send reminders
                        </Button>
                      </AlertDialog.Action>
                    </div>
                  </AlertDialog.Content>
                </AlertDialog.Portal>
              </AlertDialog.Root>
            </VerificationGate>

            <Button className={brandButton} onClick={() => openPayment()}>
              <Plus className="size-4" aria-hidden="true" />
              Record a payment
            </Button>
          </div>
        </div>

        {/* Summary tiles */}
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {tiles.map((tile) => (
            <div
              key={tile.label}
              className="rounded-2xl border border-line bg-surface px-5 phone:px-4 py-4"
            >
              <p className="text-sm text-muted">{tile.label}</p>
              <p
                className={cn(
                  'mt-0.5 font-display text-[1.75rem] tabular-nums sm:text-[2rem]',
                  tile.tone,
                )}
              >
                {tile.value}
              </p>
              <p className="text-[0.8125rem] text-muted">{tile.note}</p>
            </div>
          ))}
        </div>

        <div className="grid items-start gap-5 phone:gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(18.75rem,2fr)]">
          {/* Families owing */}
          <Tabs.Root
            value={filter}
            onValueChange={(value) => setFilter(value as Filter)}
            className="flex min-w-0 flex-col gap-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-[1.4rem] text-ink">
                Families owing
              </h2>
              <Tabs.List
                aria-label="Filter families owing"
                className="flex flex-wrap gap-2"
              >
                {FILTERS.map((f) => (
                  <Tabs.Trigger
                    key={f.id}
                    value={f.id}
                    className="min-h-10 rounded-full border border-line-strong bg-surface px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20 data-[state=active]:border-brand-btn data-[state=active]:bg-brand-btn data-[state=active]:text-white"
                  >
                    {f.label}{' '}
                    <span className="font-medium opacity-75">
                      {debtors.filter(f.test).length}
                    </span>
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
            </div>

            {FILTERS.map((f) => (
              <Tabs.Content
                key={f.id}
                value={f.id}
                className="focus-visible:outline-none"
              >
                <DebtorTable
                  rows={f.id === filter ? shown : []}
                  reminded={reminded}
                  onRemind={(id) => remind([id])}
                  onRecord={openPayment}
                />
              </Tabs.Content>
            ))}
            <p className="text-[0.8125rem] text-muted">
              Showing {shown.length} of{' '}
              {TERM_TOTALS.familiesOwing - recorded.cleared} families owing
            </p>
          </Tabs.Root>

          {/* Side column */}
          <div className="flex min-w-0 flex-col gap-5 phone:gap-4">
            <section className="rounded-2xl border border-line bg-surface px-6 phone:px-4 py-5 phone:py-4">
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="font-display text-xl text-ink">
                  Recent payments
                </h2>
                <a
                  href="#"
                  className="text-sm font-semibold text-brand-btn hover:text-brand-deep"
                >
                  All receipts
                </a>
              </div>
              {payments.length === 0 ? (
                <EmptyState
                  bare
                  illustration="payments"
                  title="No payments recorded"
                  body="Record a payment or send fee reminders to parents."
                  action={
                    <Button onClick={() => openPayment()}>
                      Record a payment
                    </Button>
                  }
                />
              ) : null}
              <ul>
                {payments.slice(0, 5).map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-3 border-t border-[#EEEAE2] py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[0.9375rem] font-semibold text-ink">
                        {p.family}
                      </p>
                      <p className="truncate text-[0.8125rem] text-muted">
                        {p.meta}
                      </p>
                    </div>
                    <p className="shrink-0 font-bold tabular-nums text-brand-btn">
                      {naira(p.amount)}
                    </p>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-line bg-surface px-6 phone:px-4 py-5 phone:py-4">
              <h2 className="mb-3 font-display text-xl text-ink">
                Fee items this term
              </h2>
              <FeeItemList />
            </section>
          </div>
        </div>
      </div>

      <RecordPaymentDialog
        open={payOpen}
        onOpenChange={setPayOpen}
        debtors={debtors}
        initialFamily={payFamily}
        onRecord={recordPayment}
      />

      <Dialog open={itemsOpen} onOpenChange={setItemsOpen}>
        <DialogContent className="animate-pop left-1/2 top-1/2 w-[min(92vw,27.5rem)] -translate-x-1/2 -translate-y-1/2">
          <DialogTitle className="font-display text-2xl text-ink">
            Fee items · {TERM_LABEL}
          </DialogTitle>
          <DialogDescription className="mb-4 mt-1 text-sm text-muted">
            What each family is billed this term, by class group.
          </DialogDescription>
          <FeeItemList />
          <div className="mt-6 phone:mt-4 flex justify-end">
            <DialogClose asChild>
              <Button variant="secondary">Close</Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function DebtorTable({
  rows,
  reminded,
  onRemind,
  onRecord,
}: {
  rows: Debtor[]
  reminded: Set<string>
  onRemind: (id: string) => void
  onRecord: (id: string) => void
}) {
  if (rows.length === 0) {
    return (
      <EmptyState
        illustration="caught-up"
        title="Nobody owes in this group"
        body="Every family here has paid in full."
      />
    )
  }

  return (
    <div className="relative overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full min-w-[45rem] border-collapse text-[0.9375rem]">
        <thead>
          <tr className="bg-[#F1EEE7] text-left text-[0.8125rem] text-ink-soft">
            <th scope="col" className="px-5 phone:px-4 py-3 font-semibold">
              Family
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Children
            </th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">
              Billed
            </th>
            <th scope="col" className="px-3 py-3 text-right font-semibold">
              Owing
            </th>
            <th scope="col" className="px-3 py-3 font-semibold">
              Last reminder
            </th>
            <th scope="col" className="px-5 phone:px-4 py-3">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => {
            const sent = reminded.has(d.id)
            return (
              <tr key={d.id} className="border-t border-[#EEEAE2]">
                <td className="px-5 phone:px-4 py-3">
                  <p className="font-semibold text-ink">{d.family}</p>
                  <p className="text-[0.8125rem] text-muted">{d.phone}</p>
                </td>
                <td className="px-3 py-3 text-sm text-ink-soft">
                  {d.children}
                </td>
                <td className="px-3 py-3 text-right tabular-nums">
                  {naira(d.billed)}
                </td>
                <td className="px-3 py-3 text-right">
                  <p className="font-bold tabular-nums text-[#A3300B]">
                    {naira(d.owing)}
                  </p>
                  <p className="text-xs text-muted">{d.daysLate} days late</p>
                </td>
                <td className="px-3 py-3 text-sm text-ink-soft">
                  {sent ? 'Just now · WhatsApp' : d.lastReminder}
                </td>
                <td className="whitespace-nowrap px-5 phone:px-4 py-3 text-right">
                  <div className="inline-flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRecord(d.id)}
                      aria-label={`Record a payment from the ${d.family}`}
                      title="Record a payment"
                      className="grid size-10 place-items-center rounded-lg text-muted transition-colors hover:bg-brand-soft hover:text-brand-btn focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
                    >
                      <Receipt className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={sent}
                      onClick={() => onRemind(d.id)}
                      className="min-h-10 rounded-lg border border-line-strong bg-surface px-3 text-sm font-semibold text-brand-btn transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20 disabled:border-transparent disabled:bg-brand-soft disabled:text-brand-btn"
                    >
                      {sent ? 'Sent' : 'Remind'}
                      {sent ? null : (
                        <span className="sr-only"> the {d.family}</span>
                      )}
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function FeeItemList() {
  return (
    <ul className="space-y-3">
      {FEE_ITEMS.map((item) => (
        <li
          key={`${item.name}-${item.scope}`}
          className="flex justify-between gap-3 text-[0.9375rem]"
        >
          <span className="text-ink">
            {item.name}{' '}
            <span className="text-[0.8125rem] text-muted">{item.scope}</span>
          </span>
          <span className="font-semibold tabular-nums text-ink">
            {naira(item.amount)}
          </span>
        </li>
      ))}
    </ul>
  )
}
