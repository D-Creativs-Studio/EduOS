import { ArrowRight, Info, Mail } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { ClipboardEvent, FormEvent, KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useOnboarding } from '../state'
import { StepHeader } from '../step-header'

const CODE_LENGTH = 6

export function VerifyStep() {
  const { state, setVerified } = useOnboarding()
  const navigate = useNavigate()
  const [code, setCode] = useState<string[]>(
    Array.from({ length: CODE_LENGTH }, () => ''),
  )
  const [error, setError] = useState('')
  const [seconds, setSeconds] = useState(30)
  const [notice, setNotice] = useState('')
  const inputs = useRef<Array<HTMLInputElement | null>>([])

  useEffect(() => {
    if (seconds <= 0) return
    const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [seconds])

  function handleChange(index: number, raw: string) {
    const digits = raw.replace(/\D/g, '')
    setError('')

    if (!digits) {
      setCode((current) =>
        current.map((value, position) => (position === index ? '' : value)),
      )
      return
    }

    setCode((current) => {
      const next = [...current]
      digits
        .slice(0, CODE_LENGTH - index)
        .split('')
        .forEach((digit, offset) => {
          next[index + offset] = digit
        })
      return next
    })

    inputs.current[Math.min(CODE_LENGTH - 1, index + digits.length)]?.focus()
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !code[index] && index > 0) {
      inputs.current[index - 1]?.focus()
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      inputs.current[index - 1]?.focus()
    }
    if (event.key === 'ArrowRight' && index < CODE_LENGTH - 1) {
      event.preventDefault()
      inputs.current[index + 1]?.focus()
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault()
    const digits = event.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, CODE_LENGTH)
    if (!digits) return

    const next: string[] = Array.from({ length: CODE_LENGTH }, () => '')
    digits.split('').forEach((digit, index) => {
      next[index] = digit
    })
    setCode(next)
    setError('')
    inputs.current[Math.min(CODE_LENGTH - 1, digits.length - 1)]?.focus()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (code.join('').length !== CODE_LENGTH) {
      setError('Enter all six digits from the email.')
      return
    }
    setVerified(true)
    navigate('/onboarding/session')
  }

  return (
    <div>
      <StepHeader
        icon={<Mail className="size-5" aria-hidden="true" />}
        eyebrow="Step 2 · Verify email"
        title="Check your inbox"
        description={
          <>
            We sent a six-digit code to{' '}
            <span className="font-medium text-ink">
              {state.account.email || 'your email address'}
            </span>
            . Enter it below to confirm the address.
          </>
        }
      />

      <form onSubmit={submit} noValidate className="space-y-6 phone:space-y-4">
        <div
          role="group"
          aria-label="Six digit verification code"
          className="flex max-w-md gap-2 sm:gap-2.5"
        >
          {code.map((digit, index) => (
            <input
              key={index}
              ref={(element) => {
                inputs.current[index] = element
              }}
              value={digit}
              onChange={(event) => handleChange(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(index, event)}
              onPaste={handlePaste}
              inputMode="numeric"
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              aria-label={`Digit ${index + 1}`}
              aria-invalid={error ? true : undefined}
              className={`h-14 w-full min-w-0 rounded-xl border bg-surface text-center font-display text-2xl tabular-nums text-ink shadow-card transition-colors focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10 aria-invalid:border-danger sm:h-16 sm:text-3xl ${
                digit ? 'border-primary/50' : 'border-line-strong'
              }`}
            />
          ))}
        </div>

        {error ? (
          <p className="text-[0.8125rem] text-danger" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-muted">
            Didn't get it?{' '}
            {seconds > 0 ? (
              <span className="tabular-nums text-ink-soft">
                Resend in 0:{String(seconds).padStart(2, '0')}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSeconds(30)
                  setNotice('A new code is on its way.')
                }}
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Resend code
              </button>
            )}
          </p>
          <Link
            to="/onboarding/account"
            className="text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            Use a different email
          </Link>
        </div>

        {notice ? (
          <p className="text-[0.8125rem] text-success" role="status">
            {notice}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="w-full">
          Verify and continue
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>

        <p className="flex items-start gap-1.5 rounded-lg border border-line bg-surface px-3 py-2.5 text-xs leading-relaxed text-muted">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          This is a preview build — any six digits will verify the address.
        </p>
      </form>
    </div>
  )
}
