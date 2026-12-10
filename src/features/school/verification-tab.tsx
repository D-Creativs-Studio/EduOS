import { FileText, Hash, Lock, ShieldCheck, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Bar, Card, CardHeader, CardRow, Pill } from '@/components/app/kit'
import type { PillTone } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { useOnboarding } from '@/features/onboarding/state'
import { KYC_ITEMS, LOCKED_ACTIONS, kycApproved } from '@/lib/kyc'
import type { KycItem, KycStatus } from '@/lib/kyc'

const MAX_MB = 5

const STATUS: Record<KycStatus, { label: string; tone: PillTone }> = {
  missing: { label: 'Needed', tone: 'amber' },
  review: { label: 'In review', tone: 'grey' },
  approved: { label: 'Approved', tone: 'green' },
}

export function VerificationTab() {
  const { state } = useOnboarding()
  const done = kycApproved(state.kyc)
  const total = KYC_ITEMS.length

  return (
    <div className="grid items-start gap-5 phone:gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card className="gap-4">
        <div className="flex items-start gap-3.5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-btn">
            <ShieldCheck className="size-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-display text-[1.5rem] leading-tight">Get your school verified</p>
            <p className="mt-1 text-sm text-ink-soft">
              Parents see a verified badge beside your name once every item is approved.
              Reviews usually take one working day.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-sm">
            <span className="font-semibold">Approved</span>
            <span className="tabular-nums text-ink-soft">
              {done} of {total}
            </span>
          </div>
          <Bar value={(done / total) * 100} label="Verification progress" />
        </div>
        <div className="flex flex-col gap-2 border-t border-line-soft pt-4">
          <p className="text-[0.9375rem] font-semibold">Locked until you’re verified</p>
          <ul className="flex flex-col gap-1.5">
            {LOCKED_ACTIONS.map((action) => (
              <li key={action} className="flex items-center gap-2 text-sm text-ink-soft">
                <Lock className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                {action}
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <div className="flex min-w-0 flex-col gap-5 phone:gap-4">
        <ItemGroup title="School documents" group="documents" />
        <ItemGroup title="Proprietor KYC" group="kyc" />
      </div>
    </div>
  )
}

function ItemGroup({ title, group }: { title: string; group: KycItem['group'] }) {
  return (
    <Card>
      <CardHeader title={title} />
      {KYC_ITEMS.filter((item) => item.group === group).map((item) => (
        <ItemRow key={item.id} item={item} />
      ))}
    </Card>
  )
}

function ItemRow({ item }: { item: KycItem }) {
  const { state, submitKyc } = useOnboarding()
  const notify = useNotify()
  const fileInput = useRef<HTMLInputElement>(null)
  const [entering, setEntering] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const record = state.kyc[item.id] ?? { status: 'missing' as const }
  const status = STATUS[record.status]
  const Icon = item.kind === 'upload' ? FileText : Hash

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > MAX_MB * 1024 * 1024) {
      notify('That file is too big', `Use a PDF or photo under ${MAX_MB} MB.`)
      return
    }
    submitKyc(item.id, file.name)
    notify(`${item.title} sent`, 'We’ll review it and let you know.')
  }

  function onNumber(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (item.kind !== 'number') return
    if (value.length !== item.digits) {
      setError(`Enter all ${item.digits} digits.`)
      return
    }
    submitKyc(item.id, `•••• ${value.slice(-4)}`)
    setEntering(false)
    setValue('')
    notify(`${item.title} sent`, 'We’ll confirm it and let you know.')
  }

  const actionLabel = record.status === 'missing' ? (item.kind === 'upload' ? 'Upload' : 'Add') : 'Replace'

  return (
    <CardRow className="flex-wrap py-3">
      <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-3">
        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-head text-ink-soft">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[0.9375rem] font-semibold">{item.title}</p>
          <p className="text-[0.8125rem] text-muted">{record.note ?? item.hint}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2.5">
        <Pill tone={status.tone}>{status.label}</Pill>
        {record.status !== 'approved' && !entering ? (
          <Button
            size="sm"
            variant={record.status === 'missing' ? 'outline' : 'ghost'}
            onClick={() => (item.kind === 'upload' ? fileInput.current?.click() : setEntering(true))}
          >
            {item.kind === 'upload' && record.status === 'missing' ? (
              <Upload className="size-4" aria-hidden="true" />
            ) : null}
            {actionLabel}
            <span className="sr-only"> {item.title}</span>
          </Button>
        ) : null}
      </div>

      {item.kind === 'upload' ? (
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={onFile}
        />
      ) : null}

      {item.kind === 'number' && entering ? (
        <form onSubmit={onNumber} noValidate className="flex w-full flex-wrap items-start gap-2 pl-12 phone:pl-0">
          <div className="flex min-w-0 flex-[1_1_12rem] flex-col gap-1">
            <input
              autoFocus
              inputMode="numeric"
              autoComplete="off"
              aria-label={item.title}
              aria-invalid={error ? true : undefined}
              placeholder={item.placeholder}
              value={value}
              maxLength={item.digits}
              onChange={(e) => {
                setValue(e.target.value.replace(/\D/g, '').slice(0, item.digits))
                setError('')
              }}
              className="h-10 w-full rounded-lg border border-line-strong bg-surface px-2.5 font-mono text-[0.9375rem] tracking-wide focus:border-brand-btn focus:outline-none focus:ring-4 focus:ring-brand-btn/15 aria-invalid:border-danger"
            />
            {error ? (
              <p role="alert" className="text-[0.8125rem] text-owe">
                {error}
              </p>
            ) : null}
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setEntering(false)
              setValue('')
              setError('')
            }}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm">
            Submit
          </Button>
        </form>
      ) : null}
    </CardRow>
  )
}
