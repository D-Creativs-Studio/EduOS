import { Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { cn } from '@/lib/utils'
import { NAV_LINKS } from './content'


/**
 * Floating navbar: clear over the dark hero, then a frosted pill once the
 * page scrolls.
 */
export function LandingNav({ signedUp }: { signedUp: boolean }) {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const solid = scrolled || open

  return (
    <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <nav
        aria-label="Main"
        className={cn(
          'mx-auto flex max-w-6xl items-center justify-between gap-4 rounded-2xl px-3 py-2 transition-all duration-500 sm:px-4',
          solid
            ? 'border border-white/10 bg-[#08271c]/80 shadow-[0_10px_40px_-12px_rgb(0_0_0/0.5)] backdrop-blur-xl'
            : 'border border-transparent',
        )}
      >
        <a href="#top" aria-label="EduOS home">
          <Logo tone="light" />
        </a>

        <ul className="hidden items-center gap-1 md:flex">
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <a
                href={l.href}
                className="rounded-full px-3.5 py-2 text-sm font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>

        <div className="hidden items-center gap-2 md:flex">
          {signedUp ? (
            <Link
              to="/app"
              className="inline-flex h-10 items-center rounded-full bg-[#f3efe4] px-4 text-sm font-semibold text-[#08271c] transition-colors hover:bg-white"
            >
              Open dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/signin"
                className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold text-white/80 transition-colors hover:text-white"
              >
                Sign in
              </Link>
              <Link
                to="/onboarding/account"
                className="inline-flex h-10 items-center rounded-full bg-[#f3efe4] px-4 text-sm font-semibold text-[#08271c] transition-colors hover:bg-white"
              >
                Get started free
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="grid size-10 place-items-center rounded-xl text-white md:hidden"
          aria-expanded={open}
          aria-controls="lp-mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </nav>

      {open ? (
        <div
          id="lp-mobile-menu"
          className="animate-rise mx-auto mt-2 max-w-6xl rounded-2xl border border-white/10 bg-[#08271c]/95 p-3 backdrop-blur-xl md:hidden"
        >
          <ul>
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-xl px-3 py-3 text-[0.9375rem] font-medium text-white/80 hover:bg-white/10"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
          <div className="mt-2 grid grid-cols-2 gap-2 border-t border-white/10 pt-3">
            {signedUp ? (
              <Link
                to="/app"
                className="col-span-2 inline-flex h-11 items-center justify-center rounded-xl bg-[#f3efe4] text-sm font-semibold text-[#08271c]"
              >
                Open dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/signin"
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-white/15 text-sm font-semibold text-white"
                >
                  Sign in
                </Link>
                <Link
                  to="/onboarding/account"
                  className="inline-flex h-11 items-center justify-center rounded-xl bg-[#f3efe4] text-sm font-semibold text-[#08271c]"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </header>
  )
}
