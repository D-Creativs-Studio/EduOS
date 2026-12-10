import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'

const highlights = [
  'Fee reminders that chase themselves',
  'Results with a tracked approval chain',
  'One record for every learner',
]

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[minmax(0,27.5rem)_1fr] xl:grid-cols-[31.25rem_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#08271c] p-10 text-[#f3efe4] lg:flex xl:p-14">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_0%_0%,#11513a_0%,transparent_60%)]" />
          <div
            className="absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)',
              backgroundSize: '44px 44px',
            }}
          />
          <div className="absolute -bottom-32 -right-24 size-96 rounded-full border border-white/10" />
          <div className="absolute -bottom-20 -right-12 size-72 rounded-full border border-white/10" />
        </div>

        <div className="relative">
          <Link to="/" aria-label="EduOS home" className="w-fit shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30">
            <Logo tone="light" />
          </Link>
        </div>

        <div className="relative max-w-sm">
          <p className="text-[0.6875rem] uppercase tracking-[0.22em] text-white/45">
            Built for Nigerian private schools
          </p>
          <h2 className="mt-5 font-display text-[2.6rem] leading-[1.04] text-white xl:text-[3rem]">
            Your school,
            <br />
            your rules.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-white/70">
            Run fees, approvals and parent messages on workflows you control —
            not the other way round.
          </p>

          <ul className="mt-8 phone:mt-5 space-y-3">
            {highlights.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-sm text-white/80"
              >
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-white/10">
                  <Check className="size-3 text-white/80" aria-hidden="true" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative flex items-center justify-between gap-4 text-[0.6875rem] text-white/40">
          <span>EduOS · v1.0 preview</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-[#7fbf9a]" />
            Aba · Umuahia
          </span>
        </div>
      </aside>

      <main className="flex min-h-svh flex-col">
        <header className="flex items-center justify-between border-b border-line/70 px-5 phone:px-4 py-4 lg:hidden">
          <Link to="/" aria-label="EduOS home" className="w-fit shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20">
            <Logo />
          </Link>
          <span className="text-xs text-muted">School setup</span>
        </header>
        <div className="flex flex-1 items-start justify-center px-5 phone:px-4 pb-16 pt-8 phone:pt-5 sm:px-8 lg:items-center lg:py-14">
          <div className="w-full max-w-[35rem]">{children}</div>
        </div>
      </main>
    </div>
  )
}
