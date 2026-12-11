import { ArrowRight, Info, Presentation } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { passwordProblem } from '@/lib/password'
import { PasswordField, TextField } from '@/components/ui/field'
import type { StaffMember } from '@/features/staff/data'
import { findByEmail, updateStaff } from '@/features/staff/store'
import { usePageTitle } from '@/lib/use-page-title'
import { DEMO_TEACHER, homeFor, signInAsAdmin, signInAsTeacher } from '@/lib/session'
import { useAuthSwap } from './auth-swap'
import { useOnboarding } from '@/features/onboarding/state'
import { Testimonials } from './testimonials'

export function SignInPage() {
  usePageTitle('Sign in')

  const navigate = useNavigate()
  const swap = useAuthSwap()
  const { reset } = useOnboarding()

  // "Set up a school": the green panel slides across and becomes the setup
  // rail. A fresh setup each time, as /onboarding/new does.
  function startSetup(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    event.preventDefault()
    swap('/onboarding/account', reset)
  }
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [resetOpen, setResetOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetSent, setResetSent] = useState(false)
  /** Staff signing in for the first time with the emailed password. */
  const [firstLogin, setFirstLogin] = useState<StaffMember | null>(null)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const next: Record<string, string> = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      next.email = 'Enter the email on your school account.'
    }
    if (!password) next.password = 'Enter your password.'

    setErrors(next)
    if (Object.keys(next).length > 0) {
      window.setTimeout(() => {
        document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      }, 0)
      return
    }

    // Registered staff who haven't signed in yet must use the emailed
    // one-time password, then choose their own.
    const member = findByEmail(email)
    if (member?.tempPassword) {
      if (password !== member.tempPassword) {
        setErrors({ password: 'That isn’t the one-time password we emailed you. Check the email from EduOS.' })
        return
      }
      setFirstLogin(member)
      return
    }

    if (member?.id) {
      updateStaff(member.id, { details: { ...member.details, lastSignIn: new Date().toISOString() } })
    }
    enter(member)
  }

  /** Teachers get the teacher view; everyone else the school admin's. */
  function enter(member?: StaffMember) {
    if (member?.group === 'teacher') {
      const subject = member.classes.split('·')[1]?.trim()
      signInAsTeacher({
        name: member.name,
        email: member.email ?? member.contact,
        title: subject ? `${member.role} · ${subject}` : member.role,
      })
      navigate(homeFor('teacher'))
    } else {
      signInAsAdmin()
      navigate(homeFor('admin'))
    }
  }

  function tryAsTeacher() {
    signInAsTeacher(DEMO_TEACHER)
    navigate(homeFor('teacher'))
  }

  function sendReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetEmail.trim())) return
    setResetSent(true)
  }

  return (
    <div className="min-h-svh lg:grid lg:h-svh lg:grid-cols-[1fr_minmax(0,30rem)]">
      {/* On desktop the page is locked to one screen; the inner scroll is
          only a safety net on unusually short windows. */}
      <main className="auth-main flex min-h-svh flex-col lg:h-full lg:min-h-0 lg:overflow-y-auto">
        <header className="flex items-center justify-between px-5 phone:px-4 py-5 phone:py-4 sm:px-8 short:py-4 tight:py-3">
          <Link to="/" aria-label="EduOS home" className="w-fit shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20">
            <Logo />
          </Link>
          <Link
            to="/onboarding/new"
            onClick={startSetup}
            className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Set up a school
          </Link>
        </header>

        <div className="flex flex-1 items-start justify-center px-5 phone:px-4 pb-16 pt-6 phone:pt-4 sm:px-8 sm:pt-12 lg:items-center lg:pb-10 lg:pt-0 short:pb-6 tight:pb-4">
          <div className="w-full max-w-[26.25rem]">
            <p className="text-[0.6875rem] font-medium uppercase tracking-[0.18em] text-primary">
              {firstLogin ? 'First sign-in' : 'Welcome back'}
            </p>
            <h1 className="mt-3 font-display text-[1.9rem] leading-tight sm:text-[2.35rem] tight:mt-2 tight:text-[2rem]">
              {firstLogin ? 'Choose your password' : 'Sign in to EduOS'}
            </h1>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-soft">
              {firstLogin ? 'You’ll use it every time you sign in from now on.' : 'Pick up where your school left off.'}
            </p>

            {firstLogin ? (
              <FirstPassword
                member={firstLogin}
                oldPassword={password}
                onDone={() => {
                  const now = new Date().toISOString()
                  updateStaff(firstLogin.id ?? firstLogin.name, {
                    status: firstLogin.status === 'invited' ? 'active' : firstLogin.status,
                    tempPassword: undefined,
                    details: {
                      ...firstLogin.details,
                      firstSignIn: firstLogin.details?.firstSignIn || now,
                      lastSignIn: now,
                      passwordSet: now,
                    },
                  })
                  enter(firstLogin)
                }}
              />
            ) : (
            <form onSubmit={submit} noValidate className="mt-8 phone:mt-5 space-y-5 phone:space-y-4 short:mt-6 short:space-y-4 tight:mt-4 tight:space-y-3">
              <TextField
                label="Email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@yourschool.ng"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  setErrors((current) => ({ ...current, email: '' }))
                }}
                error={errors.email}
              />
              <PasswordField
                label="Password"
                autoComplete="current-password"
                placeholder="Your password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value)
                  setErrors((current) => ({ ...current, password: '' }))
                }}
                error={errors.password}
              />

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Checkbox
                    id="remember"
                    checked={remember}
                    onCheckedChange={(value) => setRemember(value === true)}
                  />
                  <label htmlFor="remember" className="text-[0.8125rem] text-ink-soft">
                    Keep me signed in
                  </label>
                </div>

                <Dialog
                  open={resetOpen}
                  onOpenChange={(open) => {
                    setResetOpen(open)
                    if (!open) {
                      setResetSent(false)
                      setResetEmail('')
                    }
                  }}
                >
                  <DialogTrigger asChild>
                    <button
                      type="button"
                      className="rounded-sm text-[0.8125rem] font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/15"
                    >
                      Forgot password?
                    </button>
                  </DialogTrigger>
                  <DialogContent className="left-1/2 top-1/2 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2">
                    <DialogTitle className="font-display text-2xl text-ink">
                      Reset your password
                    </DialogTitle>
                    <DialogDescription className="mt-2 text-sm leading-relaxed text-ink-soft">
                      Enter the email on your school account and we'll send a
                      link to set a new password.
                    </DialogDescription>

                    {resetSent ? (
                      <div className="mt-5 rounded-xl border border-line bg-canvas px-4 py-3 text-sm text-ink-soft">
                        If an account exists for{' '}
                        <span className="font-medium text-ink">{resetEmail}</span>,
                        a reset link is on its way.
                      </div>
                    ) : (
                      <form onSubmit={sendReset} className="mt-5 space-y-4">
                        <TextField
                          label="Email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          placeholder="you@yourschool.ng"
                          value={resetEmail}
                          onChange={(event) => setResetEmail(event.target.value)}
                          required
                        />
                        <Button type="submit" className="w-full">
                          Send reset link
                        </Button>
                      </form>
                    )}

                    <DialogClose asChild>
                      <Button variant="ghost" className="mt-3 w-full">
                        Close
                      </Button>
                    </DialogClose>
                  </DialogContent>
                </Dialog>
              </div>

              <Button type="submit" size="lg" className="w-full">
                Sign in
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>

              <Button type="button" variant="outline" size="lg" className="w-full" onClick={tryAsTeacher}>
                <Presentation className="size-4" aria-hidden="true" />
                Try as a teacher
              </Button>

              <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                Preview build: any valid email and password signs you in as the school admin. Try as a teacher
                opens Mr. Adeyemi’s view, with his timetable and BoardOS.
              </p>
            </form>
            )}

            <p className="mt-8 phone:mt-5 text-sm text-muted short:mt-5 tight:mt-3">
              New to EduOS?{' '}
              <Link
                to="/onboarding/new"
                onClick={startSetup}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Set up your school
              </Link>
            </p>
          </div>
        </div>
      </main>

      {/* The green behind this panel belongs to the auth frame, so it can
          slide over to become the setup rail. */}
      <aside className="auth-panel-content relative z-20 hidden overflow-hidden p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-16 size-80 rounded-full border border-white/10" />
        <p className="relative text-[0.6875rem] uppercase tracking-[0.22em] text-white/45">
          From the team at D'Creativs
        </p>
        <Testimonials />
        <p className="relative flex items-center gap-2 text-[0.6875rem] text-white/40">
          <span className="size-1.5 rounded-full bg-[#7fbf9a]" />
          Aba · Umuahia · South East Nigeria
        </p>
      </aside>
    </div>
  )
}

function FirstPassword({
  member,
  oldPassword,
  onDone,
}: {
  member: StaffMember
  oldPassword: string
  onDone: () => void
}) {
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const first = String(member.details?.firstName ?? member.name)

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const err: Record<string, string> = {}
    const p = passwordProblem(next, oldPassword)
    if (p) err.next = p
    if (confirm !== next) err.confirm = 'The two passwords don’t match.'
    setErrors(err)
    if (!Object.keys(err).length) onDone()
  }

  return (
    <form onSubmit={submit} noValidate className="mt-8 phone:mt-5 space-y-5 phone:space-y-4">
      <div className="rounded-xl border border-line bg-canvas px-4 py-3 text-sm text-ink-soft">
        Welcome, <span className="font-semibold text-ink">{first}</span>. The password we emailed only works once.
        Choose your own to finish signing in.
      </div>
      <PasswordField
        label="New password"
        autoComplete="new-password"
        hint="At least 8 characters, with letters and numbers."
        value={next}
        onChange={(e) => setNext(e.target.value)}
        error={errors.next}
        autoFocus
      />
      <PasswordField
        label="Type it again"
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
      />
      <Button type="submit" size="lg" className="w-full">
        Save password and continue
        <ArrowRight className="size-4" aria-hidden="true" />
      </Button>
    </form>
  )
}
