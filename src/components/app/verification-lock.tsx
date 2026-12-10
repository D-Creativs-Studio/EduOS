import { Lock } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { useOnboarding } from '@/features/onboarding/state'
import { cn } from '@/lib/utils'

export const VERIFICATION_PATH = '/app/school?tab=verification'

/**
 * Shows `children` once the school is verified. Until then it shows a locked
 * button with the same label: it does nothing but explain why, and goes to
 * the Verification tab.
 */
export function VerificationGate({
  children,
  label,
  variant = 'secondary',
  size,
  className,
}: {
  children: ReactNode
  label: ReactNode
  variant?: ComponentProps<typeof Button>['variant']
  size?: ComponentProps<typeof Button>['size']
  className?: string
}) {
  const { kycComplete } = useOnboarding()
  const navigate = useNavigate()
  const notify = useNotify()
  if (kycComplete) return <>{children}</>

  return (
    <Button
      variant={variant}
      size={size}
      aria-disabled="true"
      title="Locked until your school is verified"
      className={cn('opacity-60 hover:opacity-80', className)}
      onClick={() => {
        notify('Verify your school first', 'Hand in the remaining documents to unlock this.')
        navigate(VERIFICATION_PATH)
      }}
    >
      <Lock className="size-4" aria-hidden="true" />
      {label}
      <span className="sr-only">(locked until your school is verified)</span>
    </Button>
  )
}
