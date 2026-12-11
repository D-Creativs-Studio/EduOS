import { useEffect } from 'react'
import { preloadAuthPages } from '@/features/auth/load-auth-pages'
import { usePageTitle } from '@/lib/use-page-title'
import { useOnboarding } from '@/features/onboarding/state'
import { Features } from './features'
import { Hero } from './hero'
import { LandingNav } from './nav'
import {
  Faq,
  FinalCta,
  Footer,
  HowItWorks,
  ModuleStrip,
  Roles,
  Stats,
} from './sections'
import { Trust } from './trust'
import { LandingTestimonials } from './testimonials'
import { Workflows } from './workflows'
import './landing.css'

/** Public marketing page at "/": what EduOS is and why a school would use it. */
export function LandingPage() {
  usePageTitle('The operating system for Nigerian schools')
  const { state } = useOnboarding()
  const signedUp = Boolean(state.completedAt)
  // Sign-in and setup are a click away: fetch them once this page is idle.
  useEffect(() => preloadAuthPages(), [])

  return (
    <div className="min-h-svh overflow-x-clip bg-canvas [scroll-behavior:smooth]">
      <a
        href="#features"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <LandingNav signedUp={signedUp} />
      <main>
        <Hero signedUp={signedUp} />
        <ModuleStrip />
        <Features />
        <Stats />
        <Workflows />
        <HowItWorks />
        <Roles />
        <LandingTestimonials />
        <Trust />
        <Faq />
        <FinalCta signedUp={signedUp} />
      </main>
      <Footer />
    </div>
  )
}
