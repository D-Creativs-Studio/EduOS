import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { usePageTitle } from '@/lib/use-page-title'
import { SchoolPreview } from './school-preview'
import { useOnboarding } from './state'
import { ONBOARDING_STEPS } from './steps-meta'
import { MobileStepper, RailStepper } from './stepper'

export function OnboardingLayout() {
  const { pathname } = useLocation()
  const { state, termComplete } = useOnboarding()

  const current = ONBOARDING_STEPS.findIndex(
    (step) => pathname === `/onboarding/${step.slug}`,
  )
  const activeStep = current >= 0 ? ONBOARDING_STEPS[current] : null
  const isReady = pathname === '/onboarding/ready'

  usePageTitle(activeStep ? `Set up · ${activeStep.label}` : 'School setup')

  const done = [
    Boolean(state.account.schoolName && state.account.email),
    state.verified,
    termComplete,
    state.workflowsReviewed,
  ]
  const firstOpen = done.indexOf(false)
  const reachable = firstOpen === -1 ? done.length - 1 : firstOpen

  // Setup is a one-time flow. Once the school is set up, its screens are
  // closed; everything they collected is edited from inside the app.
  if (state.completedAt) return <Navigate to="/app" replace />

  return (
    <div className="min-h-svh lg:flex lg:h-svh lg:min-h-0 lg:overflow-hidden">
      {/* Rail — always exactly the viewport height; it never scrolls. Content
          that doesn't fit at small heights is dropped, not overflowed. */}
      {/* The green behind the rail belongs to the auth frame, so it can
          slide over from the sign-in screen. */}
      <aside className="auth-panel-content relative z-20 hidden h-full w-[20rem] shrink-0 overflow-hidden text-[#f3efe4] lg:block xl:w-[22.5rem]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
            backgroundSize: '40px 40px',
            maskImage: 'linear-gradient(to bottom, black, transparent 70%)',
          }}
        />
        <div className="relative flex h-full flex-col gap-8 phone:gap-5 overflow-hidden p-8 short:gap-6 short:p-7 tight:gap-5 tight:p-6 xl:p-10 xl:short:p-7">
          <Link to="/" aria-label="EduOS home" className="w-fit shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30">
            <Logo tone="light" />
          </Link>

          <div className="min-h-0 shrink-0">
            <p className="mb-5 phone:mb-4 text-[0.625rem] font-medium uppercase tracking-[0.2em] text-white/40 tight:mb-3">
              School setup · about 4 minutes
            </p>
            <RailStepper
              current={isReady ? -1 : current}
              done={done}
              reachable={reachable}
            />
          </div>

          <div className="mt-auto min-h-0 space-y-4">
            <div className="tight:hidden">
              <SchoolPreview />
            </div>
            <p className="flex items-center justify-between text-[0.6875rem] text-white/35">
              <span>EduOS · v1.0 preview</span>
              <span>Progress saves as you go</span>
            </p>
          </div>
        </div>
      </aside>

      {/* Content */}
      {/* On desktop the page is locked to one screen; the inner scroll only
          kicks in as a safety net on unusually short windows. */}
      <main className="auth-main flex min-h-svh min-w-0 flex-1 flex-col lg:h-full lg:min-h-0 lg:overflow-y-auto">
        <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/90 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between px-5 phone:px-4 py-3.5 sm:px-8">
            <Link to="/" aria-label="EduOS home" className="w-fit shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20">
              <Logo />
            </Link>
            <span className="text-xs text-muted">School setup</span>
          </div>
          <MobileStepper current={isReady ? -1 : current} />
        </header>

        <div className="flex flex-1 justify-center px-5 phone:px-4 pb-12 pt-8 phone:pt-5 sm:px-8 lg:items-center lg:px-12 lg:py-8 short:py-6 tight:py-4">
          <div
            key={pathname}
            className="animate-rise w-full max-w-[37.5rem] tight:[&_button[role=combobox]]:h-10 tight:[&_input:not([type=checkbox])]:h-10"
          >
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  )
}
