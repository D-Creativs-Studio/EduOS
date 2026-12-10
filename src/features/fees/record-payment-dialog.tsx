import { useState } from 'react'
import type { FormEvent } from 'react'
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
import { naira } from './data'
import type { Debtor, PaymentMethod } from './data'

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'Transfer', label: 'Bank transfer' },
  { value: 'POS', label: 'POS' },
  { value: 'Cash', label: 'Cash' },
]

interface RecordPaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  debtors: Debtor[]
  /** Pre-selects a family when opened from a table row. */
  initialFamily?: string
  onRecord: (payment: {
    debtorId: string
    amount: number
    method: PaymentMethod
  }) => void
}

export function RecordPaymentDialog({
  open,
  onOpenChange,
  debtors,
  initialFamily,
  onRecord,
}: RecordPaymentDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="animate-pop left-1/2 top-1/2 w-[min(92vw,28.75rem)] -translate-x-1/2 -translate-y-1/2">
        {/* Keyed so each opening starts with a fresh form. */}
        {open ? (
          <PaymentForm
            key={initialFamily ?? 'new'}
            debtors={debtors}
            initialFamily={initialFamily}
            onRecord={(payment) => {
              onRecord(payment)
              onOpenChange(false)
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function PaymentForm({
  debtors,
  initialFamily,
  onRecord,
}: Pick<RecordPaymentDialogProps, 'debtors' | 'initialFamily' | 'onRecord'>) {
  const [debtorId, setDebtorId] = useState(initialFamily ?? '')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PaymentMethod>('Transfer')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const debtor = debtors.find((d) => d.id === debtorId)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = Number(amount.replace(/[^\d]/g, ''))
    const next: Record<string, string> = {}
    if (!debtor) next.family = 'Choose the family that paid.'
    if (!value) next.amount = 'Enter the amount received.'
    else if (debtor && value > debtor.owing) {
      next.amount = `That's more than the ${naira(debtor.owing)} they owe.`
    }
    setErrors(next)
    if (Object.keys(next).length > 0 || !debtor) return
    onRecord({ debtorId: debtor.id, amount: value, method })
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5 phone:space-y-4">
      <div>
        <DialogTitle className="font-display text-2xl text-ink">
          Record a payment
        </DialogTitle>
        <DialogDescription className="mt-1 text-sm text-muted">
          The family's balance updates straight away and a receipt number is
          issued.
        </DialogDescription>
      </div>

      <SelectField
        label="Family"
        value={debtorId}
        onValueChange={(value) => {
          setDebtorId(value)
          setErrors((current) => ({ ...current, family: '' }))
        }}
        options={debtors.map((d) => ({
          value: d.id,
          label: `${d.family} · owes ${naira(d.owing)}`,
        }))}
        placeholder="Choose a family"
        error={errors.family}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Amount (₦)"
          inputMode="numeric"
          placeholder="e.g. 50,000"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value)
            setErrors((current) => ({ ...current, amount: '' }))
          }}
          error={errors.amount}
          hint={debtor ? `Owes ${naira(debtor.owing)}` : undefined}
        />
        <SelectField
          label="Paid by"
          value={method}
          onValueChange={(value) => setMethod(value as PaymentMethod)}
          options={METHODS}
        />
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button
          type="submit"
          className="bg-brand-btn hover:bg-brand-deep focus-visible:ring-brand-btn/20"
        >
          Record payment
        </Button>
      </div>
    </form>
  )
}
