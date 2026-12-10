import { ArrowRight, Info } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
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

export function SignInPage() {
  usePageTitle('Sign in')

  const navigate = useNavigate()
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
    navigate('/app')
  }

  function sendReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetEmail.trim())) return
    setResetSent(true)
  }

  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[1fr_minmax(0,30rem)]">
      <main className="flex min-h-svh flex-col">
        <header className="flex items-center justify-between px-5 phone:px-4 py-5 phone:py-4 sm:px-8">
          <Logo />
          <Link
            to="/onboarding/account"
            className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Set up a school
          </Link>
        </header>

        <div className="flex flex-1 items-start justify-center px-5 phone:px-4 pb-16 pt-6 phone:pt-4 sm:px-8 sm:pt-12 lg:items-center lg:pt-0">
          <div className="w-full max-w-[26.25rem]">
            <p className="text-[0.6875rem] font-medium uppercase tracking-[0.18em] text-primary">
              {firstLogin ? 'First sign-in' : 'Welcome back'}
            </p>
            <h1 className="mt-3 font-display text-[1.9rem] leading-tight sm:text-[2.35rem]">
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
                  navigate('/app')
                }}
              />
            ) : (
            <form onSubmit={submit} noValidate className="mt-8 phone:mt-5 space-y-5 phone:space-y-4">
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

              <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                Preview build — any valid email and password will sign you in.
              </p>
            </form>
            )}

            <p className="mt-8 phone:mt-5 text-sm text-muted">
              New to EduOS?{' '}
              <Link
                to="/onboarding/account"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Set up your school
              </Link>
            </p>
          </div>
        </div>
      </main>

      <aside className="relative hidden overflow-hidden border-l border-line bg-[#08271c] p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_100%_0%,#11513a_0%,transparent_60%)]" />
          <div className="absolute -bottom-24 -left-16 size-80 rounded-full border border-white/10" />
        </div>
        <p className="relative text-[0.6875rem] uppercase tracking-[0.22em] text-white/45">
          From the team at D'Creativs
        </p>
        <blockquote className="relative">
          <p className="font-display text-[1.75rem] leading-tight text-white/95">
            “The work that happens between features is where schools lose their
            time.”
          </p>
          <footer className="mt-4 text-xs text-white/50">
            EduOS concept paper · 2026
          </footer>
        </blockquote>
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
