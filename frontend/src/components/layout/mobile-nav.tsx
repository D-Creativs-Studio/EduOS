import * as Dialog from '@radix-ui/react-dialog'
import { LayoutGrid, X } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { SchoolMark } from '@/components/brand/school-mark'
import { useOnboarding } from '@/features/onboarding/state'
import { findNavItem, navFor } from '@/lib/nav'
import type { NavItem } from '@/lib/nav'
import { useSession } from '@/lib/session'
import type { Role } from '@/lib/session'
import { cn } from '@/lib/utils'

/** The pages that get their own button on the bar; the rest live in More. */
const PRIMARY: Record<Role, string[]> = {
  admin: ['/app', '/app/students', '/app/fees', '/app/messages'],
  teacher: ['/app/teach', '/app/classes', '/app/attendance', '/app/messages'],
}

function barFor(role: Role) {
  const sections = navFor(role)
  const all = sections.flatMap((s) => s.items)
  const primary = PRIMARY[role]
  const more = sections
    .map((s) => ({ ...s, items: s.items.filter((i) => !primary.includes(i.to)) }))
    .filter((s) => s.items.length > 0)
  return {
    primary,
    primaryItems: primary.map((to) => all.find((i) => i.to === to)!),
    moreSections: more,
    moreBadge: more.flatMap((s) => s.items).reduce((sum, i) => sum + (i.badge ?? 0), 0),
  }
}

const BARS: Record<Role, ReturnType<typeof barFor>> = { admin: barFor('admin'), teacher: barFor('teacher') }

const barButton =
  'relative flex min-h-[3.25rem] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[0.6875rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60'

function Badge({ count }: { count: number }) {
  return (
    <span
      aria-hidden="true"
      className="absolute left-1/2 top-1 ml-2 grid min-w-4 place-items-center rounded-full bg-alert px-1 text-[0.625rem] font-bold leading-4 text-white ring-2 ring-brand-deep"
    >
      {count}
    </span>
  )
}

function BarLink({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.end}
      aria-label={item.badge ? `${item.label}, ${item.badge} waiting` : undefined}
      className={({ isActive }) =>
        cn(barButton, isActive ? 'bg-white/[0.16] text-white' : 'text-rail-text hover:text-white')
      }
    >
      <Icon className="size-5" aria-hidden="true" />
      <span className="max-w-full truncate">{item.label}</span>
      {item.badge ? <Badge count={item.badge} /> : null}
    </NavLink>
  )
}

/**
 * Phones and tablets: a floating pill bar with the main pages and a More
 * button that opens the rest in a bottom sheet. Hidden on desktop, where the
 * sidebar takes over.
 */
export function MobileNav() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const { state } = useOnboarding()
  const { primary, primaryItems, moreSections, moreBadge } = BARS[useSession().role]
  const inMore = !primary.includes(findNavItem(pathname).to)
  const school = state.account.schoolName || 'Your school'
  const place = [state.profile.city, state.profile.state].filter(Boolean).join(', ')

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <nav
        aria-label="Main"
        className="fixed inset-x-3 z-40 mx-auto max-w-[32.5rem] lg:hidden"
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
      >
        <div data-tour="nav" className="flex items-center gap-1 rounded-full bg-brand-deep p-1.5 shadow-[0_0.625rem_1.875rem_rgba(13,40,30,0.28)]">
          {primaryItems.map((item) => (
            <BarLink key={item.to} item={item} />
          ))}
          <Dialog.Trigger asChild>
            <button
              type="button"
              aria-label={moreBadge ? `More, ${moreBadge} waiting` : 'More'}
              className={cn(
                barButton,
                inMore || open ? 'bg-white/[0.16] text-white' : 'text-rail-text hover:text-white',
              )}
            >
              <LayoutGrid className="size-5" aria-hidden="true" />
              <span>More</span>
              {moreBadge ? <Badge count={moreBadge} /> : null}
            </button>
          </Dialog.Trigger>
        </div>
      </nav>

      <Dialog.Portal>
        <Dialog.Overlay className="animate-fade fixed inset-0 z-50 bg-scrim/35 backdrop-blur-[0.125rem] lg:hidden" />
        <Dialog.Content
          className="animate-sheet fixed inset-x-0 bottom-0 z-50 max-h-[85svh] overflow-y-auto rounded-t-[1.75rem] bg-brand-deep px-4 pt-3 text-white focus:outline-none lg:hidden"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
        >
          <div aria-hidden="true" className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/25" />
          <div className="mb-2 flex items-center justify-between px-1">
            <Dialog.Title className="font-display text-xl">More</Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="grid size-10 place-items-center rounded-full text-rail-muted hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">All other EduOS pages.</Dialog.Description>

          {moreSections.map((section) => (
            <section key={section.title ?? 'main'} className="mb-4">
              {section.title ? (
                <h3 className="px-1 pb-2 text-xs font-bold uppercase tracking-[0.12em] text-rail-muted">
                  {section.title}
                </h3>
              ) : null}
              <ul className="grid grid-cols-3 gap-2">
                {section.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        onClick={() => setOpen(false)}
                        aria-label={item.badge ? `${item.label}, ${item.badge} waiting` : undefined}
                        className={({ isActive }) =>
                          cn(
                            'relative flex min-h-[5.25rem] flex-col items-center justify-center gap-2 rounded-2xl px-2 text-center text-[0.8125rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60',
                            isActive ? 'bg-white text-brand-deep' : 'bg-white/[0.08] text-rail-text hover:bg-white/[0.14] hover:text-white',
                          )
                        }
                      >
                        <Icon className="size-[1.375rem]" aria-hidden="true" />
                        <span>{item.label}</span>
                        {item.badge ? (
                          <span
                            aria-hidden="true"
                            className="absolute right-2 top-2 rounded-full bg-alert px-1.5 text-[0.6875rem] font-bold leading-[1.125rem] text-white"
                          >
                            {item.badge}
                          </span>
                        ) : null}
                      </NavLink>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}

          <div className="mt-1 flex items-center gap-3 border-t border-white/[0.14] px-1 pt-4">
            <SchoolMark
              name={school}
              logo={state.profile.logo}
              color={state.profile.color}
              className="bg-white! font-display text-brand-btn!"
            />
            <div className="min-w-0">
              <p className="truncate text-[0.9375rem] font-semibold">{school}</p>
              <p className="truncate text-[0.8125rem] text-rail-muted">{place || 'Location not set'}</p>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
