import {
  ArrowLeft,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  MessageCircle,
  Pencil,
  Phone,
  ShieldCheck,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Card, CardHeader, EmptyState, Pill, initialsOf, type PillTone } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import type { StaffMember } from './data'
import { makeTempPassword, removeStaff, updateStaff, useStaff } from './store'

const STATUS: Record<StaffMember['status'], { label: string; tone: PillTone }> = {
  active: { label: 'Active', tone: 'green' },
  leave: { label: 'On leave', tone: 'amber' },
  invited: { label: 'Not signed in yet', tone: 'amber' },
}

const ACCESS: Record<string, string[]> = {
  Teacher: ['Take registers for their classes', 'Enter scores for their subjects', 'Message parents of their students'],
  HOD: ['Everything a teacher can do', 'Approve results for their department', 'See department attendance'],
  'Vice principal': ['Everything an HOD can do', 'See whole-school attendance and results'],
  Principal: ['Approve and publish results', 'See every class, register and report', 'Approve staff leave'],
  Bursar: ['Record payments and issue receipts', 'See fees and debtors', 'No access to results'],
  'Admin officer': ['Manage student and staff records', 'Send announcements'],
  Proprietor: ['Full access to everything', 'Billing, staff and school settings'],
}

const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const fmtWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

export function StaffProfilePage() {
  const { id } = useParams()
  const staff = useStaff()
  const m = staff.find((s) => s.id === id)
  usePageTitle(m?.name ?? 'Staff profile')

  if (!m) {
    return (
      <EmptyState
        illustration="search"
        title="We couldn’t find that staff member"
        body="They may have been removed, or the link is old."
        action={
          <Button asChild>
            <Link to="/app/staff">Back to staff</Link>
          </Button>
        }
      />
    )
  }
  return <Profile m={m} />
}

function Profile({ m }: { m: StaffMember }) {
  const notify = useNotify()
  const navigate = useNavigate()
  const [reset, setReset] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const d = m.details ?? {}
  const v = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : '')
  const subjects = Array.isArray(d.subjects) ? (d.subjects as string[]) : []
  const photo = v('photo')
  const phone = v('phone') || (m.contact.includes('@') ? '' : m.contact)
  const roleKey = m.role.split(' · ')[0]
  const complete = Boolean(v('firstName'))
  const status = STATUS[m.status]
  const intl = phone.replace(/\D/g, '').replace(/^0/, '234')

  const activity = [
    ['Registered on EduOS', v('registeredAt')],
    ['Login details emailed', v('loginSent')],
    ['First signed in', v('firstSignIn')],
    ['Password reset by the school', v('passwordReset')],
    ['Chose their own password', v('passwordSet')],
    ['Record updated', v('updatedAt')],
    ['Last signed in', v('lastSignIn')],
  ]
    .filter(([, when]) => when)
    .sort((a, b) => b[1].localeCompare(a[1]))

  function resetPassword() {
    const temp = makeTempPassword()
    updateStaff(m.id!, {
      tempPassword: temp,
      details: { ...d, passwordReset: new Date().toISOString(), loginSent: new Date().toISOString() },
    })
    setReset(temp)
  }

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <Link
        to="/app/staff"
        className="inline-flex items-center gap-1.5 self-start text-[0.9375rem] font-semibold text-brand-btn hover:text-brand-deep"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Staff
      </Link>

      {/* Identity */}
      <section className="flex flex-wrap items-center gap-5 phone:gap-4 rounded-2xl border border-line bg-surface px-6 phone:px-4 py-5 phone:py-4">
        <span className="grid h-[7rem] w-[5.75rem] shrink-0 place-items-center overflow-hidden rounded-xl bg-brand-soft font-display text-3xl text-brand-btn">
          {photo ? <img src={photo} alt="" className="size-full object-cover" /> : initialsOf(m.name)}
        </span>
        <div className="min-w-0 flex-[1_1_16.25rem]">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[2rem] leading-tight text-ink">{m.name}</h1>
            <Pill tone={status.tone}>{status.label}</Pill>
          </div>
          <p className="mt-1 text-[0.9375rem] text-ink-soft">
            {m.role}
            {v('department') && !m.role.includes(v('department')) ? ` · ${v('department')}` : ''}
            {m.staffId ? ` · ${m.staffId}` : ''}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {m.email ? (
              <Button asChild size="sm" variant="secondary">
                <a href={`mailto:${m.email}`}>
                  <Mail className="size-4" aria-hidden="true" />
                  Email
                </a>
              </Button>
            ) : null}
            {phone ? (
              <>
                <Button asChild size="sm" variant="secondary">
                  <a href={`tel:${phone.replace(/\s/g, '')}`}>
                    <Phone className="size-4" aria-hidden="true" />
                    Call
                  </a>
                </Button>
                <Button asChild size="sm" variant="secondary">
                  <a href={`https://wa.me/${intl}`} target="_blank" rel="noreferrer">
                    <MessageCircle className="size-4" aria-hidden="true" />
                    WhatsApp
                  </a>
                </Button>
              </>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5 self-start">
          <Button asChild>
            <Link to={`/app/staff/${m.id}/edit`}>
              <Pencil className="size-4" aria-hidden="true" />
              Edit details
            </Link>
          </Button>
        </div>
      </section>

      {complete ? null : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F3D9B8] bg-[#FDF4E7] px-5 phone:px-4 py-3.5">
          <p className="text-[0.9375rem] text-[#7A4A08]">
            This record was added before the registration form, so some details are missing.
          </p>
          <Button asChild size="sm" variant="secondary">
            <Link to={`/app/staff/${m.id}/edit`}>Complete the record</Link>
          </Button>
        </div>
      )}

      <div className="grid items-start gap-5 phone:gap-4 lg:grid-cols-[minmax(0,1fr)_21.25rem]">
        <div className="grid min-w-0 gap-5 phone:gap-4 xl:grid-cols-2">
          <Block title="Personal details">
            <Row k="Full name" v={[v('title'), v('firstName'), v('middleName'), v('surname')].filter(Boolean).join(' ') || m.name} />
            <Row k="Gender" v={v('gender')} />
            <Row k="Date of birth" v={v('dob') ? `${fmtDate(v('dob'))} · ${age(v('dob'))} years` : ''} />
            <Row k="State of origin" v={[v('stateOfOrigin'), v('lga')].filter(Boolean).join(' · ')} />
            <Row k="Marital status" v={v('marital')} />
            <Row k="Religion" v={v('religion')} />
          </Block>

          <Block title="Contact">
            <Row k="Email" v={m.email ?? ''} />
            <Row k="Phone" v={phone} />
            <Row k="Other phone" v={v('altPhone')} />
            <Row k="Home address" v={v('address')} />
          </Block>

          <Block title="Role and classes" className="xl:col-span-2">
            <div className="grid gap-x-8 sm:grid-cols-2">
              <div>
                <Row k="Role" v={m.role} />
                <Row k="Employment" v={v('employment')} />
                <Row k="Started" v={fmtDate(v('startDate'))} />
              </div>
              <div>
                <Row k="Staff ID" v={m.staffId ?? ''} />
                <Row k="Form class" v={v('formClass') && v('formClass') !== 'none' ? v('formClass') : ''} />
                <Row k="Teaches" v={subjects.length ? `${subjects.length} subjects` : m.classes} />
              </div>
            </div>
            {subjects.length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {subjects.map((s) => (
                  <span key={s} className="rounded-full bg-brand-soft px-2.5 py-1 text-[0.8125rem] font-semibold text-brand-btn">
                    {s}
                  </span>
                ))}
              </div>
            ) : null}
          </Block>

          <Block title="Qualifications">
            <Row k="Highest" v={v('qualification')} />
            <Row k="Course" v={v('course')} />
            <Row k="Institution" v={[v('institution'), v('gradYear')].filter(Boolean).join(', ')} />
            <Row k="TRCN number" v={v('trcn')} />
          </Block>

          <Block title="Next of kin">
            <Row k="Name" v={v('nokName')} />
            <Row k="Relationship" v={v('nokRelationship')} />
            <Row k="Phone" v={v('nokPhone')} />
          </Block>

          <Block title="Salary account" note="Only the proprietor and bursar can see this." className="xl:col-span-2">
            <div className="grid gap-x-8 sm:grid-cols-3">
              <Row k="Bank" v={v('bank')} stack />
              <AccountNumber value={v('accountNumber')} />
              <Row k="Account name" v={v('accountName')} stack />
            </div>
          </Block>
        </div>

        {/* Side: login, access, activity */}
        <div className="flex min-w-0 flex-col gap-5 phone:gap-4 lg:sticky lg:top-24">
          <Card className="gap-3">
            <CardHeader className="mb-0" title="Login" />
            <div className="rounded-xl bg-head px-3.5 py-3 text-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">Username</p>
              <p className="mt-0.5 truncate font-semibold text-ink">{m.email ?? 'No email on file'}</p>
            </div>
            <p className="text-[0.8125rem] text-ink-soft">
              {m.tempPassword
                ? m.status === 'invited'
                  ? `Login emailed ${v('loginSent') ? fmtDate(v('loginSent')) : ''}. They haven’t signed in yet.`
                  : 'A new one-time password was sent. They’ll choose their own when they next sign in.'
                : v('lastSignIn')
                  ? `Last signed in ${fmtWhen(v('lastSignIn'))}. They manage their own password.`
                  : 'They manage their own password.'}
            </p>
            <div className="flex flex-col gap-2">
              {m.status === 'invited' ? (
                <Button
                  variant="secondary"
                  disabled={!m.email}
                  onClick={() => {
                    updateStaff(m.id!, { details: { ...d, loginSent: new Date().toISOString() } })
                    notify('Login details sent again', m.email)
                  }}
                >
                  <Mail className="size-4" aria-hidden="true" />
                  Resend login
                </Button>
              ) : null}
              <Button variant="secondary" disabled={!m.email} onClick={resetPassword}>
                <KeyRound className="size-4" aria-hidden="true" />
                Reset password
              </Button>
            </div>
            {m.email ? null : (
              <p className="text-[0.8125rem] text-owe">Add an email in “Edit details” to give them a login.</p>
            )}
          </Card>

          <Card className="gap-2.5">
            <CardHeader className="mb-0" title="What they can do" />
            <ul className="flex flex-col gap-1.5">
              {(ACCESS[roleKey] ?? ACCESS.Teacher).map((a) => (
                <li key={a} className="flex items-start gap-2 text-sm text-ink-soft">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-btn" aria-hidden="true" />
                  {a}
                </li>
              ))}
            </ul>
          </Card>

          {activity.length ? (
            <Card className="gap-2">
              <CardHeader className="mb-0" title="Activity" />
              <ol className="flex flex-col">
                {activity.map(([what, when]) => (
                  <li key={what} className="flex items-start gap-3 border-t border-line-soft py-2 first:border-t-0">
                    <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-btn" />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">{what}</span>
                      <span className="block text-[0.8125rem] text-muted">{fmtWhen(when)}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </Card>
          ) : null}

          <Card className="gap-2.5">
            <CardHeader className="mb-0" title="Status" />
            <div className="flex flex-wrap gap-2">
              {m.status === 'leave' ? (
                <Button size="sm" variant="secondary" onClick={() => (updateStaff(m.id!, { status: 'active' }), notify(`${m.name} is back from leave`))}>
                  Mark back from leave
                </Button>
              ) : m.status === 'active' ? (
                <Button size="sm" variant="secondary" onClick={() => (updateStaff(m.id!, { status: 'leave' }), notify(`${m.name} marked on leave`))}>
                  Mark on leave
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                className={cn(confirmRemove ? 'text-[#B42318]' : 'text-ink-soft')}
                onClick={() => {
                  if (!confirmRemove) {
                    setConfirmRemove(true)
                    window.setTimeout(() => setConfirmRemove(false), 4000)
                    return
                  }
                  removeStaff(m.id!)
                  notify('Removed', `${m.name} can no longer sign in.`)
                  navigate('/app/staff')
                }}
              >
                {confirmRemove ? 'Click again to remove' : 'Remove from staff'}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      <Dialog open={reset !== null} onOpenChange={(o) => !o && setReset(null)}>
        <DialogContent className="animate-pop left-1/2 top-1/2 w-[min(92vw,27.5rem)] -translate-x-1/2 -translate-y-1/2">
          <DialogTitle className="font-display text-2xl">New password sent</DialogTitle>
          <DialogDescription className="mt-1 text-sm text-ink-soft">
            We emailed a one-time password to <strong className="text-ink">{m.email}</strong>. Their old password no longer
            works, and they’ll choose a new one when they sign in.
          </DialogDescription>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-head px-4 py-3">
            <span className="min-w-0 flex-1 font-mono text-[1.0625rem] font-semibold text-ink">{reset}</span>
            <button
              type="button"
              aria-label="Copy password"
              onClick={() => {
                void navigator.clipboard?.writeText(reset ?? '')
                notify('Password copied')
              }}
              className="grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-surface hover:text-ink"
            >
              <Copy className="size-4" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-2 text-[0.8125rem] text-muted">Share it in person only if their email isn’t working.</p>
          <DialogClose asChild>
            <Button className="mt-4 w-full">Done</Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ---------- Parts ---------- */

function Block({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  return (
    <Card className={cn('gap-1', className)}>
      <CardHeader className="mb-0" title={title} />
      {note ? <p className="-mt-1 mb-1 text-[0.8125rem] text-muted">{note}</p> : null}
      <dl>{children}</dl>
    </Card>
  )
}

function Row({ k, v, stack }: { k: string; v: string; stack?: boolean }) {
  return (
    <div
      className={cn(
        'border-t border-line-soft py-2.5 text-[0.9375rem] first:border-t-0',
        stack ? 'flex flex-col gap-0.5 sm:border-t-0' : 'grid grid-cols-[8.125rem_minmax(0,1fr)] gap-3',
      )}
    >
      <dt className={cn('text-muted', stack && 'text-[0.8125rem]')}>{k}</dt>
      <dd className={cn('min-w-0 break-words font-medium', !v && 'font-normal text-muted/80')}>{v || 'Not recorded'}</dd>
    </div>
  )
}

function AccountNumber({ value }: { value: string }) {
  const [show, setShow] = useState(false)
  return (
    <div className="flex flex-col gap-0.5 border-t border-line-soft py-2.5 text-[0.9375rem] sm:border-t-0">
      <dt className="text-[0.8125rem] text-muted">Account number</dt>
      <dd className="flex items-center gap-2 font-medium">
        {value ? (
          <>
            <span className="font-mono tabular-nums">{show ? value : `•••••• ${value.slice(-4)}`}</span>
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Hide account number' : 'Show account number'}
              className="grid size-8 place-items-center rounded-md text-muted hover:bg-canvas hover:text-ink"
            >
              {show ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          </>
        ) : (
          <span className="font-normal text-muted/80">Not recorded</span>
        )}
      </dd>
    </div>
  )
}

function age(dob: string) {
  return Math.floor((Date.now() - new Date(dob).getTime()) / 3.15576e10)
}
