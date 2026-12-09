export const ONBOARDING_STEPS = [
  {
    slug: 'account',
    label: 'School account',
    detail: 'Name, admin and sign-in',
  },
  {
    slug: 'verify',
    label: 'Verify email',
    detail: 'Confirm the six-digit code',
  },
  {
    slug: 'session',
    label: 'Session & term',
    detail: 'The term you are in now',
  },
  {
    slug: 'workflows',
    label: 'Starter workflows',
    detail: 'Switch on what you need',
  },
] as const

export type OnboardingSlug = (typeof ONBOARDING_STEPS)[number]['slug']
