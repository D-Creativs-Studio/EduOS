import { ArrowLeft, Check, Copy, ImageUp, Mail, RefreshCw, X } from 'lucide-react'
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Card, PageHeader } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { TextField } from '@/components/ui/field'
import { SelectField } from '@/components/ui/select'
import { useOnboarding } from '@/features/onboarding/state'
import { LEVELS } from '@/features/school/data'
import { readImageFile } from '@/features/school/image-file'
import { NIGERIAN_STATES } from '@/lib/nigeria'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import type { StaffGroup, StaffMember } from './data'
import { addStaff, claimStaffId, findByEmail, getMember, makeTempPassword, peekStaffId, updateStaff } from './store'

/* ---------- Options ---------- */

const opts = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }))

const TITLES = opts(['Mr.', 'Mrs.', 'Miss', 'Ms.', 'Dr.', 'Prof.', 'Rev.'])
const GENDERS = opts(['Female', 'Male'])
const MARITAL = opts(['Single', 'Married', 'Widowed', 'Divorced', 'Prefer not to say'])
const RELIGIONS = opts(['Christianity', 'Islam', 'Other', 'Prefer not to say'])
const ROLES: { value: string; label: string; group: StaffGroup; teaches: boolean }[] = [
  { value: 'Teacher', label: 'Teacher', group: 'teacher', teaches: true },
  { value: 'HOD', label: 'Head of department', group: 'lead', teaches: true },
  { value: 'Vice principal', label: 'Vice principal', group: 'lead', teaches: true },
  { value: 'Principal', label: 'Principal', group: 'lead', teaches: false },
  { value: 'Bursar', label: 'Bursar', group: 'admin', teaches: false },
  { value: 'Admin officer', label: 'Admin officer', group: 'admin', teaches: false },
]
const DEPARTMENTS = opts(['Sciences', 'Arts and humanities', 'Commercial', 'Languages', 'Mathematics', 'Technical and vocational', 'Junior secondary'])
const EMPLOYMENT = opts(['Full time', 'Part time', 'Contract', 'NYSC corps member', 'Volunteer'])
const QUALIFICATIONS = opts(['SSCE', 'OND', 'NCE', 'HND', 'B.Ed', 'B.Sc / B.A', 'PGDE', 'M.Ed', 'M.Sc / M.A', 'PhD'])
const RELATIONSHIPS = opts(['Spouse', 'Parent', 'Brother', 'Sister', 'Child', 'Relative', 'Friend'])
const BANKS = opts(['Access Bank', 'Ecobank', 'Fidelity Bank', 'First Bank', 'FCMB', 'GTBank', 'Keystone Bank', 'Kuda', 'Moniepoint', 'OPay', 'PalmPay', 'Polaris Bank', 'Stanbic IBTC', 'Sterling Bank', 'UBA', 'Union Bank', 'Wema Bank', 'Zenith Bank'])
const SUBJECTS = ['English Language', 'Mathematics', 'Basic Science', 'Basic Technology', 'Social Studies', 'Civic Education', 'Igbo Language', 'Yoruba Language', 'Hausa Language', 'French', 'CRS', 'IRS', 'Agricultural Science', 'Computer Studies', 'Home Economics', 'Physical and Health Education', 'Cultural and Creative Arts', 'Business Studies', 'Biology', 'Chemistry', 'Physics', 'Further Mathematics', 'Economics', 'Government', 'Literature in English', 'Geography', 'Financial Accounting', 'Commerce']
const FORM_CLASSES = [
  { value: 'none', label: 'Not a form teacher' },
  ...LEVELS.flatMap((l) => l.arms.split(',').map((a) => `${l.name} ${a.trim()}`)).map((c) => ({ value: c, label: c })),
]

/* ---------- Form model ---------- */

type F = Record<string, string>
const INITIAL: F = {
  title: '', firstName: '', middleName: '', surname: '', gender: '', dob: '', marital: '', stateOfOrigin: '', lga: '', religion: '',
  email: '', phone: '', altPhone: '', address: '',
  staffId: '', role: 'Teacher', department: '', employment: 'Full time', startDate: '', formClass: 'none',
  qualification: '', course: '', institution: '', gradYear: '', trcn: '',
  nokName: '', nokRelationship: '', nokPhone: '',
  bank: '', accountNumber: '', accountName: '',
}

const SECTIONS = [
  { id: 'personal', label: 'Personal details', fields: ['title', 'firstName', 'surname', 'gender', 'dob', 'stateOfOrigin'] },
  { id: 'contact', label: 'Contact', fields: ['email', 'phone', 'address', 'altPhone'] },
  { id: 'employment', label: 'Role and classes', fields: ['role', 'employment', 'startDate', 'subjects'] },
  { id: 'qualifications', label: 'Qualifications', fields: ['qualification', 'course', 'institution', 'gradYear'] },
  { id: 'kin', label: 'Next of kin', fields: ['nokName', 'nokRelationship', 'nokPhone'] },
  { id: 'bank', label: 'Salary account', fields: ['accountNumber'] },
  { id: 'login', label: 'Login details', fields: ['password'] },
] as const

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE = /^(\+?234|0)[789][01]\d{8}$/

/** New registrations need everything; edits to an existing record only the basics. */
const CORE = new Set(['firstName', 'surname'])

function validate(f: F, subjects: string[], password: string | null, selfId?: string): Record<string, string> {
  const e: Record<string, string> = {}
  const editing = selfId !== undefined
  const need = (k: string, msg: string) => {
    if ((!editing || CORE.has(k)) && !f[k]?.trim()) e[k] = msg
  }
  need('title', 'Choose a title.')
  need('firstName', 'Enter their first name.')
  need('surname', 'Enter their surname.')
  need('gender', 'Choose one.')
  need('dob', 'Enter their date of birth.')
  if (f.dob) {
    const age = (Date.now() - new Date(f.dob).getTime()) / 3.15576e10
    if (age < 18 || age > 80) e.dob = 'Check the date. Staff must be 18 or older.'
  }
  need('stateOfOrigin', 'Choose a state.')
  if (!EMAIL.test(f.email.trim())) e.email = 'Enter a valid email. Their login is sent here.'
  else if (findByEmail(f.email, selfId)) e.email = 'Someone on your staff already uses this email.'
  if (!PHONE.test(f.phone.replace(/[\s-]/g, ''))) e.phone = 'Enter a Nigerian number, e.g. 0803 555 0100.'
  if (f.altPhone.trim() && !PHONE.test(f.altPhone.replace(/[\s-]/g, ''))) e.altPhone = 'Check this number.'
  need('address', 'Enter their home address.')
  need('employment', 'Choose one.')
  need('startDate', 'Enter the date they started.')
  if (!editing && ROLES.find((r) => r.value === f.role)?.teaches && subjects.length === 0) e.subjects = 'Pick at least one subject they teach.'
  need('qualification', 'Choose their highest qualification.')
  need('course', 'Enter the course they studied.')
  need('institution', 'Enter the school they attended.')
  if ((!editing || f.gradYear) && !/^(19[5-9]\d|20[0-4]\d)$/.test(f.gradYear)) e.gradYear = 'Enter a year, e.g. 2015.'
  need('nokName', 'Enter a next of kin.')
  need('nokRelationship', 'Choose one.')
  if ((!editing || f.nokPhone) && !PHONE.test(f.nokPhone.replace(/[\s-]/g, ''))) e.nokPhone = 'Enter a Nigerian number.'
  if (f.accountNumber && !/^\d{10}$/.test(f.accountNumber)) e.accountNumber = 'Account numbers are 10 digits.'
  if (password !== null && (password.length < 8 || !/\d/.test(password) || !/[A-Za-z]/.test(password)))
    e.password = 'Use at least 8 characters with letters and numbers.'
  return e
}

/* ---------- Page ---------- */

/** Fill the form from an existing record (edit mode). */
function formFrom(m: StaffMember): F {
  const d = m.details ?? {}
  const str = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : '')
  const f: F = { ...INITIAL }
  for (const k of Object.keys(INITIAL)) f[k] = str(k) || f[k]
  if (!str('firstName')) {
    // Older records only have a display name like "Mrs. Obi" or "Dr. Ibe".
    const parts = m.name.split(/\s+/)
    const title = TITLES.find((t) => t.value === parts[0])?.value
    const rest = title ? parts.slice(1) : parts
    f.title = title ?? ''
    f.firstName = rest.length > 1 ? rest[0] : ''
    f.surname = rest.length > 1 ? rest.slice(1).join(' ') : (rest[0] ?? '')
  }
  if (!f.email) f.email = m.email ?? ''
  if (!f.phone) f.phone = m.contact.includes('@') ? '' : m.contact
  f.staffId = f.staffId || m.staffId || ''
  if (!str('role')) {
    const base = m.role.split(' · ')[0]
    f.role = ROLES.find((r) => r.value === base)?.value ?? (m.group === 'admin' ? 'Admin officer' : 'Teacher')
    if (m.role.includes(' · ')) f.department = DEPARTMENTS.find((d) => m.role.includes(d.value))?.value ?? ''
  }
  return f
}

export function StaffRegisterPage() {
  const { id: editId } = useParams()
  const existing = editId ? getMember(editId) : undefined
  usePageTitle(existing ? `Edit ${existing.name}` : 'Register staff')
  const notify = useNotify()
  const navigate = useNavigate()
  const { state } = useOnboarding()
  const school = state.account.schoolName || 'Your school'

  const [f, setF] = useState<F>(() => (existing ? formFrom(existing) : INITIAL))
  const [subjects, setSubjects] = useState<string[]>(() =>
    Array.isArray(existing?.details?.subjects) ? (existing.details.subjects as string[]) : [],
  )
  const [photo, setPhoto] = useState<string | null>(() => (existing?.details?.photo as string) || null)
  const [password, setPassword] = useState(makeTempPassword)
  const [sendNow, setSendNow] = useState(true)
  const [tried, setTried] = useState(false)
  const [done, setDone] = useState<StaffMember | null>(null)

  const pw = existing ? null : password
  const errors = useMemo(() => (tried ? validate(f, subjects, pw, existing?.id) : {}), [tried, f, subjects, pw, existing?.id])
  const set = (k: string) => (v: string) => setF((cur) => ({ ...cur, [k]: v }))
  const input = (k: string) => ({
    value: f[k],
    onChange: (e: ChangeEvent<HTMLInputElement>) => set(k)(e.target.value),
    error: errors[k],
  })
  const role = ROLES.find((r) => r.value === f.role)!
  const fullName = [f.title, f.firstName, f.middleName, f.surname].filter(Boolean).join(' ')

  function submit(e: FormEvent) {
    e.preventDefault()
    setTried(true)
    const errs = validate(f, subjects, pw, existing?.id)
    if (Object.keys(errs).length) {
      notify('Check the highlighted fields', `${Object.keys(errs).length} to fix before ${existing ? 'saving' : 'registering'}.`)
      window.setTimeout(() => {
        const el = document.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid="true"]')
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        el?.focus({ preventScroll: true })
      }, 0)
      return
    }
    const formClass = f.formClass !== 'none' ? `${f.formClass} form teacher` : ''
    if (existing) {
      const email = f.email.trim()
      updateStaff(existing.id!, {
        name: `${f.title} ${f.firstName} ${f.surname}`.trim(),
        role: f.role === 'HOD' && f.department ? `HOD · ${f.department}` : f.role,
        classes: role.teaches
          ? [formClass, subjects.join(', ')].filter(Boolean).join(' · ') || 'Not assigned yet'
          : role.value === 'Bursar' ? 'Fees and receipts' : 'Whole school',
        contact: email,
        email,
        group: role.group,
        details: { ...existing.details, ...f, subjects, photo: photo ?? '', updatedAt: new Date().toISOString() },
      })
      notify('Changes saved', `${f.firstName} ${f.surname}`.trim())
      navigate(`/app/staff/${existing.id}`)
      return
    }
    const staffId = claimStaffId()
    const member: StaffMember = {
      id: `stf-${Date.now()}`,
      name: `${f.title} ${f.firstName} ${f.surname}`.trim(),
      role: f.role === 'HOD' && f.department ? `HOD · ${f.department}` : f.role,
      classes: role.teaches
        ? [formClass, subjects.join(', ')].filter(Boolean).join(' · ')
        : role.value === 'Bursar' ? 'Fees and receipts' : 'Whole school',
      contact: f.email.trim(),
      email: f.email.trim(),
      staffId,
      status: 'invited',
      group: role.group,
      tempPassword: password,
      details: {
        ...f,
        staffId,
        subjects,
        photo: photo ?? '',
        registeredAt: new Date().toISOString(),
        loginSent: sendNow ? new Date().toISOString() : '',
      },
    }
    addStaff(member)
    setDone(member)
    window.scrollTo({ top: 0 })
    notify(
      `${member.name} registered`,
      sendNow ? `Login details sent to ${member.email}.` : 'Send their login from the Staff list when ready.',
    )
  }

  if (done) {
    return (
      <Registered
        member={done}
        school={school}
        sent={Boolean(done.details?.loginSent)}
        onSendNow={() => {
          const details = { ...done.details, loginSent: new Date().toISOString() }
          updateStaff(done.id!, { details })
          setDone({ ...done, details })
          notify('Login details sent', done.email)
        }}
        onAnother={() => {
          setF(INITIAL)
          setSubjects([])
          setPhoto(null)
          setPassword(makeTempPassword())
          setTried(false)
          setDone(null)
        }}
        onList={() => navigate('/app/staff')}
      />
    )
  }

  const sectionErrors = (fields: readonly string[]) => fields.filter((k) => errors[k]).length
  const sectionDone = (fields: readonly string[]) =>
    fields.every((k) => (k === 'subjects' ? !role.teaches || subjects.length > 0 : k === 'password' ? password.length >= 8 : k === 'altPhone' || k === 'accountNumber' ? true : Boolean(f[k]?.trim())))

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        eyebrow={
          <Link
            to={existing ? `/app/staff/${existing.id}` : '/app/staff'}
            className="inline-flex items-center gap-1.5 font-semibold text-brand-btn hover:text-brand-deep"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            {existing ? existing.name : 'Staff'}
          </Link>
        }
        title={existing ? 'Edit staff record' : 'Register staff'}
      />

      <div className="grid items-start gap-5 phone:gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5 phone:gap-4">
          <Section id="personal" n={1} title="Personal details">
            <div className="flex flex-wrap items-start gap-5 phone:gap-4">
              <PhotoPicker photo={photo} onChange={setPhoto} name={`${f.firstName} ${f.surname}`} />
              <div className="grid min-w-0 flex-[1_1_20rem] gap-4 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
                <SelectField label="Title" placeholder="Title" value={f.title} onValueChange={set('title')} options={TITLES} error={errors.title} />
                <TextField label="First name" autoComplete="off" {...input('firstName')} />
                <TextField label="Middle name" optional className="sm:col-span-2" {...input('middleName')} />
                <TextField label="Surname" className="sm:col-span-2" {...input('surname')} />
              </div>
            </div>
            <Grid>
              <SelectField label="Gender" placeholder="Choose" value={f.gender} onValueChange={set('gender')} options={GENDERS} error={errors.gender} />
              <TextField label="Date of birth" type="date" {...input('dob')} />
              <SelectField label="State of origin" placeholder="Choose a state" value={f.stateOfOrigin} onValueChange={set('stateOfOrigin')} options={opts(NIGERIAN_STATES)} error={errors.stateOfOrigin} />
              <TextField label="LGA" optional placeholder="e.g. Aba North" {...input('lga')} />
              <SelectField label="Marital status" placeholder="Optional" value={f.marital} onValueChange={set('marital')} options={MARITAL} />
              <SelectField label="Religion" placeholder="Optional" value={f.religion} onValueChange={set('religion')} options={RELIGIONS} />
            </Grid>
          </Section>

          <Section id="contact" n={2} title="Contact">
            <Grid>
              <TextField label="Email" type="email" inputMode="email" placeholder="name@example.com" hint="Their login details are sent here." {...input('email')} />
              <TextField label="Phone" type="tel" inputMode="tel" placeholder="0803 555 0100" {...input('phone')} />
              <TextField label="Other phone" optional type="tel" inputMode="tel" {...input('altPhone')} />
              <TextField label="Home address" placeholder="Street, town" {...input('address')} />
            </Grid>
          </Section>

          <Section id="employment" n={3} title="Role and classes">
            <Grid>
              <TextField
                label="Staff ID"
                value={existing?.staffId ?? peekStaffId()}
                readOnly
                aria-readonly="true"
                className="[&_input]:bg-head [&_input]:font-mono [&_input]:text-ink-soft"
                hint="Assigned by EduOS. It starts with your school's code, so no two schools share one."
              />
              <SelectField label="Role" value={f.role} onValueChange={set('role')} options={ROLES} hint={accessNote(f.role)} />
              {role.teaches ? (
                <SelectField label="Department" placeholder="Optional" value={f.department} onValueChange={set('department')} options={DEPARTMENTS} />
              ) : null}
              <SelectField label="Employment" value={f.employment} onValueChange={set('employment')} options={EMPLOYMENT} error={errors.employment} />
              <TextField label="Start date" type="date" {...input('startDate')} />
              {role.teaches ? (
                <SelectField label="Form class" value={f.formClass} onValueChange={set('formClass')} options={FORM_CLASSES} hint="The class whose register and report cards they manage." />
              ) : null}
            </Grid>
            {role.teaches ? (
              <fieldset data-invalid={errors.subjects ? 'true' : undefined} tabIndex={-1} className="focus:outline-none">
                <legend className="mb-2 text-sm font-medium text-ink">
                  Subjects they teach{' '}
                  {subjects.length ? <span className="font-normal text-muted">· {subjects.length} picked</span> : null}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {SUBJECTS.map((s) => {
                    const on = subjects.includes(s)
                    return (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setSubjects((cur) => (on ? cur.filter((x) => x !== s) : [...cur, s]))}
                        className={cn(
                          'min-h-9 rounded-full border px-3 text-[0.8125rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20',
                          on ? 'border-brand-btn bg-brand-soft text-brand-btn' : 'border-line-strong bg-surface text-ink-soft hover:text-ink',
                        )}
                      >
                        {on ? '✓ ' : ''}
                        {s}
                      </button>
                    )
                  })}
                </div>
                {errors.subjects ? <p className="mt-2 text-[0.8125rem] text-danger">{errors.subjects}</p> : null}
              </fieldset>
            ) : null}
          </Section>

          <Section id="qualifications" n={4} title="Qualifications">
            <Grid>
              <SelectField label="Highest qualification" placeholder="Choose" value={f.qualification} onValueChange={set('qualification')} options={QUALIFICATIONS} error={errors.qualification} />
              <TextField label="Course studied" placeholder="e.g. Mathematics Education" {...input('course')} />
              <TextField label="Institution" placeholder="e.g. University of Nigeria, Nsukka" {...input('institution')} />
              <TextField label="Year" inputMode="numeric" maxLength={4} placeholder="2015" {...input('gradYear')} />
              <TextField label="TRCN number" optional hint="Teachers Registration Council of Nigeria" {...input('trcn')} />
            </Grid>
          </Section>

          <Section id="kin" n={5} title="Next of kin">
            <Grid>
              <TextField label="Full name" {...input('nokName')} />
              <SelectField label="Relationship" placeholder="Choose" value={f.nokRelationship} onValueChange={set('nokRelationship')} options={RELATIONSHIPS} error={errors.nokRelationship} />
              <TextField label="Phone" type="tel" inputMode="tel" {...input('nokPhone')} />
            </Grid>
          </Section>

          <Section id="bank" n={6} title="Salary account" note="Optional. Only the proprietor and bursar can see this.">
            <Grid>
              <SelectField label="Bank" placeholder="Choose a bank" value={f.bank} onValueChange={set('bank')} options={BANKS} />
              <TextField
                label="Account number"
                inputMode="numeric"
                maxLength={10}
                value={f.accountNumber}
                onChange={(e) => set('accountNumber')(e.target.value.replace(/\D/g, ''))}
                error={errors.accountNumber}
              />
              <TextField label="Account name" optional {...input('accountName')} />
            </Grid>
          </Section>
        </div>

        {/* Side: progress, login and submit */}
        <div className="flex flex-col gap-5 phone:gap-4 lg:sticky lg:top-24">
          <Card className="hidden gap-1 px-4 py-4 lg:flex">
            {SECTIONS.filter((s) => !existing || s.id !== 'login').map((s, i) => {
              const bad = sectionErrors(s.fields)
              const ok = sectionDone(s.fields)
              return (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  className="flex min-h-9 items-center gap-2.5 rounded-lg px-2 text-sm font-semibold text-ink-soft hover:bg-canvas hover:text-ink"
                >
                  <span
                    className={cn(
                      'grid size-6 shrink-0 place-items-center rounded-full text-xs',
                      bad ? 'bg-[#FDE3E0] text-[#8A1C12]' : ok ? 'bg-brand-btn text-white' : 'bg-head text-muted',
                    )}
                  >
                    {bad ? '!' : ok ? <Check className="size-3.5" strokeWidth={3} aria-hidden="true" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{s.label}</span>
                  {bad ? <span className="text-xs text-[#8A1C12]">{bad} to fix</span> : null}
                </a>
              )
            })}
          </Card>

          {existing ? (
            <Card className="gap-3">
              <h2 className="font-display text-xl text-ink">Save changes</h2>
              <p className="text-[0.8125rem] text-ink-soft">
                Their login stays the same. To send a new password, use “Reset password” on their profile.
              </p>
              <Button type="submit" size="lg" className="w-full">
                Save changes
              </Button>
              <Button asChild variant="secondary" className="w-full">
                <Link to={`/app/staff/${existing.id}`}>Cancel</Link>
              </Button>
            </Card>
          ) : (
          <Card id="login" className="scroll-mt-24 gap-4">
            <div>
              <h2 className="font-display text-xl text-ink">Login details</h2>
              <p className="mt-1 text-[0.8125rem] text-ink-soft">
                They sign in with their email and this one-time password, then choose their own.
              </p>
            </div>
            <div className="rounded-xl bg-head px-3.5 py-3 text-sm">
              <p className="text-xs font-bold uppercase tracking-wide text-muted">Username</p>
              <p className="mt-0.5 truncate font-semibold text-ink">{f.email.trim() || 'Their email address'}</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="temp-password" className="text-sm font-medium text-ink">
                One-time password
              </label>
              <div className="flex gap-2">
                <input
                  id="temp-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value.replace(/\s/g, ''))}
                  aria-invalid={errors.password ? true : undefined}
                  className="h-11 min-w-0 flex-1 rounded-[0.625rem] border border-line-strong bg-surface px-3 font-mono text-[0.9375rem] text-ink focus:border-brand-btn focus:outline-none focus:ring-4 focus:ring-brand-btn/15 aria-invalid:border-danger"
                />
                <IconButton label="Make a new password" onClick={() => setPassword(makeTempPassword())}>
                  <RefreshCw className="size-4" aria-hidden="true" />
                </IconButton>
                <IconButton
                  label="Copy password"
                  onClick={() => {
                    void navigator.clipboard?.writeText(password)
                    notify('Password copied')
                  }}
                >
                  <Copy className="size-4" aria-hidden="true" />
                </IconButton>
              </div>
              {errors.password ? (
                <p className="text-[0.8125rem] text-danger">{errors.password}</p>
              ) : (
                <p className="text-[0.8125rem] text-muted">Made for you. You can type your own instead.</p>
              )}
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
              <Checkbox checked={sendNow} onCheckedChange={(v) => setSendNow(v === true)} className="mt-0.5" />
              <span>
                <span className="font-semibold">Email the login details now</span>
                <span className="block text-[0.8125rem] text-muted">
                  To {f.email.trim() || 'their email'}. They must change the password the first time they sign in.
                </span>
              </span>
            </label>
            <Button type="submit" size="lg" className="w-full">
              {sendNow ? (
                <>
                  <Mail className="size-4" aria-hidden="true" />
                  Register and send login
                </>
              ) : (
                'Register staff'
              )}
            </Button>
            {fullName.trim() ? (
              <p className="-mt-1 text-center text-[0.8125rem] text-muted">
                Registering {fullName} as {role.label.toLowerCase()}
              </p>
            ) : null}
          </Card>
          )}
        </div>
      </div>
    </form>
  )
}

function accessNote(role: string) {
  switch (role) {
    case 'Teacher':
      return 'Can take registers and enter scores for their classes.'
    case 'HOD':
    case 'Vice principal':
      return 'Teacher access, plus approving results for their department.'
    case 'Principal':
      return 'Can approve and publish results for the whole school.'
    case 'Bursar':
      return 'Can record payments and see fees. No results access.'
    default:
      return 'Can manage students, staff records and messages.'
  }
}

/* ---------- After registering ---------- */

function Registered({
  member,
  school,
  sent,
  onSendNow,
  onAnother,
  onList,
}: {
  member: StaffMember
  school: string
  sent: boolean
  onSendNow: () => void
  onAnother: () => void
  onList: () => void
}) {
  const first = String(member.details?.firstName ?? member.name)
  const schoolId = useOnboarding().state.schoolId
  return (
    <div className="mx-auto flex w-full max-w-[47.5rem] flex-col gap-5 phone:gap-4">
      <Card className="items-center gap-3 py-8 phone:py-5 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-brand-soft text-brand-btn">
          <Check className="size-7" strokeWidth={3} aria-hidden="true" />
        </span>
        <h1 className="font-display text-[1.9rem] leading-tight text-ink">{member.name} is registered</h1>
        <p className="max-w-[28.75rem] text-[0.9375rem] text-ink-soft">
          {sent ? (
            <>
              We emailed their login details to <strong className="text-ink">{member.email}</strong>. They’ll choose their own
              password the first time they sign in.
            </>
          ) : (
            <>Their login hasn’t been sent yet. Send it when they’re ready to start.</>
          )}
        </p>
        <p className="text-sm text-muted">
          Staff ID {member.staffId} · {member.role}
        </p>
        <div className="mt-2 flex flex-wrap justify-center gap-2.5">
          {sent ? null : (
            <Button onClick={onSendNow}>
              <Mail className="size-4" aria-hidden="true" />
              Send login now
            </Button>
          )}
          <Button variant="secondary" onClick={onAnother}>
            Register another
          </Button>
          <Button variant={sent ? 'primary' : 'secondary'} onClick={onList}>
            Back to staff
          </Button>
        </div>
      </Card>

      <section aria-label="The email they receive" className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
          {sent ? 'The email they received' : 'The email they’ll receive'}
        </p>
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="border-b border-line-soft px-5 phone:px-4 py-3 text-sm">
            <p>
              <span className="text-muted">From </span>
              {school} on EduOS &lt;no-reply@eduos.app&gt;
            </p>
            <p>
              <span className="text-muted">To </span>
              {member.email}
            </p>
            <p className="mt-1 font-semibold text-ink">Your {school} staff login</p>
          </div>
          <div className="flex flex-col gap-3 px-5 phone:px-4 py-4 text-[0.9375rem] leading-relaxed text-ink">
            <p>Hello {first},</p>
            <p>
              {school} has set up your EduOS account. Use these details to sign in on your phone or computer:
            </p>
            <dl className="grid gap-1 rounded-xl bg-head px-4 py-3 text-sm sm:grid-cols-[9.375rem_minmax(0,1fr)]">
              <dt className="text-muted">School ID</dt>
              <dd className="font-mono font-semibold">{schoolId}</dd>
              <dt className="text-muted">Staff ID</dt>
              <dd className="font-mono font-semibold">{member.staffId}</dd>
              <dt className="text-muted">Sign-in page</dt>
              <dd className="font-semibold">{window.location.origin}/signin</dd>
              <dt className="text-muted">Email</dt>
              <dd className="font-semibold">{member.email}</dd>
              <dt className="text-muted">One-time password</dt>
              <dd className="font-mono font-semibold">{member.tempPassword}</dd>
            </dl>
            <p>
              When you sign in, you’ll be asked to choose your own password. You can change it again any time from your account
              menu.
            </p>
            <p className="text-sm text-muted">If you weren’t expecting this, please tell the school office.</p>
          </div>
        </div>
        <p className="text-[0.8125rem] text-muted">
          Preview build: no real email is sent. Use these details on the sign-in page to try the staff side.
        </p>
      </section>
    </div>
  )
}

/* ---------- Small parts ---------- */

function Section({ id, n, title, note, children }: { id: string; n: number; title: string; note?: string; children: ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-24 gap-4">
      <div>
        <h2 className="flex items-center gap-2.5 font-display text-xl text-ink">
          <span className="grid size-7 place-items-center rounded-full bg-brand-soft font-sans text-sm font-bold text-brand-btn">{n}</span>
          {title}
        </h2>
        {note ? <p className="mt-1 text-[0.8125rem] text-muted">{note}</p> : null}
      </div>
      {children}
    </Card>
  )
}

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-11 shrink-0 place-items-center rounded-[0.625rem] border border-line-strong bg-surface text-ink-soft hover:bg-canvas hover:text-ink focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
    >
      {children}
    </button>
  )
}

function PhotoPicker({ photo, onChange, name }: { photo: string | null; onChange: (p: string | null) => void; name: string }) {
  const notify = useNotify()
  const ref = useRef<HTMLInputElement>(null)
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      onChange(await readImageFile(file, { maxMb: 5, maxWidth: 320 }))
    } catch (err) {
      notify('That photo didn’t work', err instanceof Error ? err.message : undefined)
    }
  }
  const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
  return (
    <div className="flex flex-col items-center gap-2">
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={pick} />
      <div className="relative">
        <button
          type="button"
          onClick={() => ref.current?.click()}
          aria-label={photo ? 'Change passport photo' : 'Add passport photo'}
          className="grid h-[7.5rem] w-[6.25rem] place-items-center overflow-hidden rounded-xl border-2 border-dashed border-line-strong bg-canvas text-muted hover:border-brand-btn hover:text-brand-btn focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
        >
          {photo ? (
            <img src={photo} alt="" className="size-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-1 text-xs font-semibold">
              {initials ? <span className="font-display text-2xl">{initials}</span> : <ImageUp className="size-6" aria-hidden="true" />}
              Passport photo
            </span>
          )}
        </button>
        {photo ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="Remove photo"
            className="absolute -right-2 -top-2 grid size-7 place-items-center rounded-full border border-line bg-surface text-ink-soft shadow-sm hover:text-ink"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <span className="text-xs text-muted">Optional</span>
    </div>
  )
}
