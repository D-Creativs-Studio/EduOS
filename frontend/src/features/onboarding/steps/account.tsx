import { ArrowRight, Lock } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { PasswordField, TextField } from '@/components/ui/field'
import { useAuthSwap } from '@/features/auth/auth-swap'
import { useOnboarding } from '../state'
import { StepHeader } from '../step-header'

export function AccountStep() {
  const { state, patchAccount } = useOnboarding()
  const navigate = useNavigate()
  const swap = useAuthSwap()
  const [form, setForm] = useState(state.account)
  const [password, setPassword] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: '' }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const next: Record<string, string> = {}
    const schoolName = form.schoolName.trim()
    const fullName = form.fullName.trim()
    const email = form.email.trim()
    const phone = form.phone.trim()

    if (!schoolName) next.schoolName = 'Enter the name of your school.'
    if (!fullName) next.fullName = 'Enter your full name.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      next.email = 'Enter a valid email address.'
    }
    if (phone.replace(/\D/g, '').length < 7) {
      next.phone = 'Enter a phone number we can reach you on.'
    }
    if (password.length < 8) {
      next.password = password
        ? 'Use at least 8 characters.'
        : 'Create a password for your account.'
    }
    if (!accepted) next.terms = 'Accept the data processing terms to continue.'

    setErrors(next)

    if (Object.keys(next).length > 0) {
      window.setTimeout(() => {
        document
          .querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus()
      }, 0)
      return
    }

    patchAccount({ schoolName, fullName, email, phone })
    navigate('/onboarding/verify')
  }

  return (
    <div>
      <StepHeader
        eyebrow="Step 1 · School account"
        title="Start with your school"
        description="This account will own your school's data on EduOS. You can invite staff and set permissions once you're inside."
      />

      <form onSubmit={submit} noValidate className="space-y-5 phone:space-y-4 short:space-y-4">
        <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2 short:gap-y-3">
          <TextField
            label="School name"
            placeholder="e.g. Grace Academy"
            autoComplete="organization"
            className="sm:col-span-2"
            value={form.schoolName}
            onChange={(event) => update('schoolName', event.target.value)}
            error={errors.schoolName}
          />
          <TextField
            label="Your full name"
            placeholder="e.g. Pleasant Johnson"
            autoComplete="name"
            value={form.fullName}
            onChange={(event) => update('fullName', event.target.value)}
            error={errors.fullName}
          />
          <TextField
            label="Phone number"
            type="tel"
            inputMode="tel"
            placeholder="0801 234 5678"
            autoComplete="tel"
            value={form.phone}
            onChange={(event) => update('phone', event.target.value)}
            error={errors.phone}
          />
          <TextField
            label="Work email"
            type="email"
            inputMode="email"
            placeholder="you@yourschool.ng"
            autoComplete="email"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            error={errors.email}
          />
          <PasswordField
            label="Password"
            placeholder="At least 8 characters"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={errors.password}
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-start gap-3">
            <Checkbox
              id="terms"
              className="mt-0.5"
              checked={accepted}
              onCheckedChange={(value) => {
                setAccepted(value === true)
                setErrors((current) => ({ ...current, terms: '' }))
              }}
              aria-invalid={errors.terms ? true : undefined}
              aria-describedby={errors.terms ? 'terms-error' : undefined}
            />
            <label
              htmlFor="terms"
              className="text-[0.8125rem] leading-relaxed text-ink-soft"
            >
              I agree to the EduOS data processing terms — the school stays the
              data controller.
            </label>
          </div>
          {errors.terms ? (
            <p id="terms-error" className="text-[0.8125rem] text-danger">
              {errors.terms}
            </p>
          ) : null}
        </div>

        <div className="space-y-3 pt-1">
          <Button type="submit" size="lg" className="w-full">
            Continue to verification
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
          <div className="flex flex-col gap-2 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-1.5">
              <Lock className="size-3.5 shrink-0" aria-hidden="true" />
              Each school's data is isolated.
            </p>
            <p className="text-sm">
              Already have an account?{' '}
              <Link
                to="/signin"
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
                  event.preventDefault()
                  swap('/signin')
                }}
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </form>
    </div>
  )
}
