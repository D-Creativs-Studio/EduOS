import { EduosLoader } from '@/components/brand/eduos-loader'
import { PAGE_LOADER_MS } from '@/lib/loading'
import { clearStrayScrollLock } from '@/lib/scroll-lock'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as Tooltip from '@radix-ui/react-tooltip'
import {
  ChevronDown,
  ArrowLeftRight,
  Compass,
  Monitor,
  Moon,
  Sun,
  KeyRound,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import type { CSSProperties, FormEvent, ReactNode } from 'react'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { MobileNav } from '@/components/layout/mobile-nav'
import { SchoolMark } from '@/components/brand/school-mark'
import { ChangePasswordDialog } from '@/components/app/change-password-dialog'
import { CountBadge, SearchField, initialsOf } from '@/components/app/kit'
import { cleanInput, looksLikeAttack } from '@/lib/safe-input'
import { OfflineState, useOffline } from '@/components/app/offline-state'
import { ToastProvider } from '@/components/app/toast'
import { useOnboarding } from '@/features/onboarding/state'
import { ProductTour } from '@/features/tour/tour'
import { Assistant } from '@/features/assistant/assistant'
import { startTour, useTour } from '@/features/tour/store'
import { PANEL_WIDTH, useAssistantOpen } from '@/features/assistant/panel'
import { brandVars } from '@/lib/brand'
import { useTheme } from '@/lib/theme'
import type { ThemePref } from '@/lib/theme'
import { findNavItem, navFor, shellTitle } from '@/lib/nav'
import { DEMO_TEACHER, canOpen, homeFor, signInAsAdmin, signInAsTeacher, useSession } from '@/lib/session'
import { cn } from '@/lib/utils'

const COLLAPSE_KEY = 'eduos.sidebar.collapsed'

/** Desktop sidebar collapsed to icons, remembered on this device. */
function useCollapsedRail() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_KEY) === '1'
    } catch {
      return false
    }
  })
  function toggle() {
    setCollapsed((cur) => {
      const next = !cur
      try {
        window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0')
      } catch {
        // Storage can be unavailable (private mode); the toggle still works.
      }
      return next
    })
  }
  return [collapsed, toggle] as const
}

/** Shows the item's name beside the rail when only its icon is visible. */
function RailTip({
  label,
  show,
  children,
}: {
  label: string
  show: boolean
  children: ReactNode
}) {
  if (!show) return <>{children}</>
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content
          side="right"
          sideOffset={10}
          className="z-50 rounded-lg bg-ink px-2.5 py-1.5 text-[0.8125rem] font-semibold text-white shadow-panel"
        >
          {label}
          <Tooltip.Arrow className="fill-ink" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

function NavList({
  onNavigate,
  collapsed = false,
}: {
  onNavigate?: () => void
  collapsed?: boolean
}) {
  const { role } = useSession()
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {navFor(role).map((section, index) => (
        <div key={section.title ?? index} className="flex flex-col gap-0.5">
          {section.title ? (
            collapsed ? (
              <>
                <span
                  aria-hidden="true"
                  className="mx-2 my-2.5 block h-px bg-white/[0.14] tight:my-1.5"
                />
                <p className="sr-only">{section.title}</p>
              </>
            ) : (
              <p className="px-3 pb-1.5 pt-4 text-xs font-bold uppercase tracking-[0.12em] text-rail-muted short:pt-3 tight:pb-1 tight:pt-2">
                {section.title}
              </p>
            )
          ) : null}
          {section.items.map((item) => {
            const Icon = item.icon
            const name = item.badge
              ? `${item.label}, ${item.badge} waiting`
              : item.label
            return (
              // The tooltip sits on a wrapper: NavLink computes its className
              // from the active state, which the tooltip's prop merge breaks.
              <RailTip key={item.to} label={name} show={collapsed}>
                <div className="relative">
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    aria-label={collapsed ? name : undefined}
                    className={({ isActive }) =>
                      cn(
                        'relative flex min-h-11 items-center gap-3 rounded-[0.625rem] text-[0.9375rem] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50 short:min-h-10 tight:min-h-9',
                        collapsed ? 'justify-center px-0' : 'px-3',
                        isActive
                          ? 'bg-white/[0.14] font-semibold text-white'
                          : 'text-rail-text hover:bg-white/[0.07] hover:text-white',
                      )
                    }
                  >
                    <Icon
                      className="size-[1.125rem] shrink-0"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    {collapsed ? (
                      item.badge ? (
                        <span
                          aria-hidden="true"
                          className="absolute left-1/2 top-1 ml-1.5 grid min-w-4 place-items-center rounded-full bg-alert px-1 text-[0.625rem] font-bold leading-4 text-white ring-2 ring-brand-deep"
                        >
                          {item.badge}
                        </span>
                      ) : null
                    ) : (
                      <>
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.badge ? (
                          <CountBadge>{item.badge}</CountBadge>
                        ) : null}
                      </>
                    )}
                  </NavLink>
                </div>
              </RailTip>
            )
          })}
        </div>
      ))}
    </nav>
  )
}

function SchoolFooter({ collapsed = false }: { collapsed?: boolean }) {
  const { state } = useOnboarding()
  const name = state.account.schoolName || 'Your school'
  const place = [state.profile.city, state.profile.state]
    .filter(Boolean)
    .join(', ')

  return (
    <RailTip label={name} show={collapsed}>
      <div
        tabIndex={collapsed ? 0 : undefined}
        aria-label={collapsed ? name : undefined}
        className={cn(
          'flex shrink-0 items-center gap-3 border-t border-white/[0.14] pt-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50',
          collapsed ? 'justify-center px-0' : 'px-2',
        )}
      >
        <SchoolMark
          name={name}
          logo={state.profile.logo}
          color={state.profile.color}
          className="bg-white! text-brand-btn! font-display"
        />
        {collapsed ? null : (
          <div className="min-w-0">
            <p className="truncate text-[0.9375rem] font-semibold text-white">
              {name}
            </p>
            <p className="truncate text-[0.8125rem] text-rail-muted">
              {place || 'Location not set'}
            </p>
          </div>
        )}
      </div>
    </RailTip>
  )
}

function Rail({
  onNavigate,
  collapsed = false,
  onToggle,
}: {
  onNavigate?: () => void
  collapsed?: boolean
  /** Desktop only: shows the collapse button. */
  onToggle?: () => void
}) {
  const header =
    collapsed && onToggle ? (
      // Collapsed: the logo itself is the expand button. Hovering or
      // focusing it swaps the mark for the expand icon.
      <RailTip label="Expand sidebar" show>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={false}
          aria-controls="app-sidebar"
          aria-label="Expand sidebar"
          className="group relative grid size-11 place-items-center rounded-[0.6875rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
        >
          <span className="transition-opacity duration-150 group-hover:opacity-0 group-focus-visible:opacity-0">
            <Logo tone="light" compact />
          </span>
          <span
            aria-hidden="true"
            className="absolute inset-0 grid place-items-center rounded-[0.6875rem] bg-white/10 text-white opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            <PanelLeftOpen className="size-5" />
          </span>
        </button>
      </RailTip>
    ) : (
      <>
        <Logo tone="light" />
        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            aria-expanded
            aria-controls="app-sidebar"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="grid size-9 shrink-0 place-items-center rounded-lg text-rail-muted transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
          >
            <PanelLeftClose className="size-[1.125rem]" aria-hidden="true" />
          </button>
        ) : null}
      </>
    )

  return (
    <Tooltip.Provider delayDuration={150}>
      <div
        className={cn(
          'mb-2.5 flex shrink-0 items-center border-b border-white/[0.14] pb-3.5 pt-1',
          collapsed ? 'justify-center px-0' : 'justify-between gap-2 px-2',
        )}
      >
        {header}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none]">
        <NavList onNavigate={onNavigate} collapsed={collapsed} />
      </div>
      <SchoolFooter collapsed={collapsed} />
    </Tooltip.Provider>
  )
}

const THEMES: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'Device', icon: Monitor },
]

function UserMenu() {
  const { state } = useOnboarding()
  const theme = useTheme()
  const navigate = useNavigate()
  const session = useSession()
  const teacher = session.role === 'teacher'
  const fullName = (teacher ? session.name : state.account.fullName).trim() || (teacher ? 'Teacher' : 'School admin')
  const email = teacher ? session.email : state.account.email
  const [changing, setChanging] = useState(false)

  return (
    <>
    <ChangePasswordDialog open={changing} onOpenChange={setChanging} />
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="flex min-h-11 items-center gap-2.5 rounded-full py-1 pl-1 pr-1 text-left transition-colors hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20 sm:pr-2"
          aria-label={`Account menu for ${fullName}, ${session.title}`}
        >
          <span
            aria-hidden="true"
            className="grid size-[2.375rem] place-items-center rounded-full bg-brand-btn text-sm font-bold text-white"
          >
            {initialsOf(fullName)}
          </span>
          <span className="hidden sm:block">
            <span className="block max-w-[9.375rem] truncate text-[0.9375rem] font-semibold leading-tight text-ink">
              {fullName}
            </span>
            <span className="block max-w-[9.375rem] truncate text-xs leading-tight text-muted">
              {session.title}
            </span>
          </span>
          <ChevronDown
            className="hidden size-3.5 text-muted sm:block"
            aria-hidden="true"
          />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-panel"
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold text-ink">
              {fullName}
            </p>
            <p className="truncate text-xs text-muted">
              {email || 'demo@eduos.app'}
            </p>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Label className="px-3 pb-1.5 pt-1 text-xs font-semibold text-muted">
            Appearance
          </DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            value={theme.pref}
            onValueChange={(v) => theme.setPref(v as ThemePref)}
            className="mx-1.5 mb-1 grid grid-cols-3 gap-1 rounded-[0.625rem] bg-head p-1"
          >
            {THEMES.map((t) => {
              const Icon = t.icon
              return (
                <DropdownMenu.RadioItem
                  key={t.value}
                  value={t.value}
                  // Keep the menu open so the change can be seen.
                  onSelect={(event) => event.preventDefault()}
                  className="flex cursor-pointer flex-col items-center gap-1 rounded-lg px-1 py-1.5 text-xs font-medium text-ink-soft outline-none data-[highlighted]:bg-surface/70 data-[state=checked]:bg-surface data-[state=checked]:text-ink data-[state=checked]:shadow-sm"
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {t.label}
                </DropdownMenu.RadioItem>
              )
            })}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          {/* The demo moves between the two views; a real teacher can't. */}
          {!teacher || session.demo ? (
            <DropdownMenu.Item
              onSelect={() => {
                if (teacher) signInAsAdmin()
                else signInAsTeacher(DEMO_TEACHER)
                navigate(homeFor(teacher ? 'admin' : 'teacher'))
              }}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-ink outline-none data-[highlighted]:bg-canvas"
            >
              <ArrowLeftRight className="size-4" aria-hidden="true" />
              {teacher ? 'Switch to the admin view' : 'See the teacher view'}
            </DropdownMenu.Item>
          ) : null}
          {/* The tour walks through the admin pages. */}
          {teacher ? null : (
            <DropdownMenu.Item
              onSelect={() => {
                navigate('/app')
                startTour()
              }}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-ink outline-none data-[highlighted]:bg-canvas"
            >
              <Compass className="size-4" aria-hidden="true" />
              Take the tour
            </DropdownMenu.Item>
          )}
          <DropdownMenu.Item
            onSelect={() => setChanging(true)}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-ink outline-none data-[highlighted]:bg-canvas"
          >
            <KeyRound className="size-4" aria-hidden="true" />
            Change password
          </DropdownMenu.Item>
          <DropdownMenu.Item
            onSelect={() => {
              signInAsAdmin()
              navigate('/signin')
            }}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-sm text-[#B42318] outline-none data-[highlighted]:bg-canvas"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    </>
  )
}

function useTermLabel() {
  const { state } = useOnboarding()
  const { term, session, startDate, endDate } = state.term
  if (!term) return 'Term not set'
  const base = `${term} term · ${session.replace(/^(\d{4})\/\d{2}(\d{2})$/, '$1/$2')}`
  const start = new Date(startDate).getTime()
  const end = new Date(endDate).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) {
    return base
  }
  const week = 7 * 24 * 60 * 60 * 1000
  const total = Math.max(1, Math.ceil((end - start) / week))
  const now = Math.min(
    total,
    Math.max(1, Math.ceil((Date.now() - start) / week)),
  )
  return `${base} · Week ${now} of ${total}`
}

/** Pages whose title lives in the top bar rather than above the page. */
export function AppShell() {
  const { state } = useOnboarding()
  const { dark } = useTheme()
  const [collapsed, toggleCollapsed] = useCollapsedRail()
  const [query, setQuery] = useState('')
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const termLabel = useTermLabel()
  const current = findNavItem(pathname)
  const headerTitle = shellTitle(pathname)
  const offline = useOffline()
  const tour = useTour()
  const { role } = useSession()
  // The assistant knows the whole school (fees, staff, workflows): admins only.
  const assistantOpen = useAssistantOpen() && role === 'admin'
  // The panel hides while offline or during the tour, so only make room when it shows.
  const docked = assistantOpen && !offline && tour?.status !== 'running'

  // Show the EduOS loader for a moment whenever the page changes. Query
  // changes (search, filters) don't count. The first page is covered by the
  // start-up splash, so it starts out ready.
  // Never leave a page unable to scroll because a lock wasn't let go.
  useEffect(() => {
    clearStrayScrollLock()
  }, [pathname])

  // Skipped during the product tour, which moves between pages on its own.
  const touring = tour?.status === 'running'
  const [readyPath, setReadyPath] = useState(pathname)
  const pageLoading = readyPath !== pathname && !touring
  useEffect(() => {
    const timer = window.setTimeout(
      () => setReadyPath(pathname),
      touring ? 0 : PAGE_LOADER_MS,
    )
    return () => window.clearTimeout(timer)
  }, [pathname, touring])

  // Brand tokens live on <html> so portalled dialogs, menus and toasts get
  // the school's colour too.
  useEffect(() => {
    const root = document.documentElement
    const vars = brandVars(state.profile.color, dark) as Record<string, string>
    for (const [name, value] of Object.entries(vars)) {
      root.style.setProperty(name, value)
    }
    return () => {
      for (const name of Object.keys(vars)) root.style.removeProperty(name)
    }
  }, [state.profile.color, dark])

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const q = cleanInput(query, 100).trim()
    if (looksLikeAttack(q)) return
    navigate(q ? `/app/students?q=${encodeURIComponent(q)}` : '/app/students')
  }

  return (
    <ToastProvider>
      <div
        className={cn(
          'min-h-svh bg-canvas lg:grid lg:transition-[grid-template-columns] lg:duration-200 motion-reduce:transition-none',
          collapsed ? 'lg:grid-cols-[4.75rem_1fr]' : 'lg:grid-cols-[16.5rem_1fr]',
        )}
      >
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:text-ink focus:shadow-panel"
        >
          Skip to content
        </a>

        {/* Pinned to the viewport: stays put while the page content scrolls. */}
        <aside
          id="app-sidebar"
          data-tour="nav"
          className={cn(
            'hidden min-w-0 overflow-hidden bg-brand-deep py-5 phone:py-4 text-white lg:sticky lg:top-0 lg:flex lg:h-svh lg:flex-col short:py-4 tight:py-3',
            collapsed ? 'px-3' : 'px-4',
          )}
        >
          <Rail collapsed={collapsed} onToggle={toggleCollapsed} />
        </aside>

        {/* The AI panel docks on the right and the page narrows beside it. Below
            1200px that would leave too little room, so it floats over the page. */}
        <div
          style={docked ? ({ '--ai-w': PANEL_WIDTH } as CSSProperties) : undefined}
          className="flex min-h-svh min-w-0 flex-col min-[75rem]:pr-[var(--ai-w,0rem)] lg:transition-[padding] lg:duration-200 motion-reduce:transition-none"
        >
          <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-canvas/90 px-4 phone:px-3 py-3 backdrop-blur sm:px-6 sm:py-3.5 lg:px-9">
            {/* One row on every screen: top-level page name (from
                tablet up), search, then term and account. Deeper pages (a class
                register, a staff profile) show their own heading below. */}
            {headerTitle ? (
              <h1 className="hidden shrink-0 font-display text-[1.75rem] leading-none text-ink sm:block">
                {headerTitle}
              </h1>
            ) : null}
            <form
              role="search"
              data-tour="search"
              onSubmit={search}
              className="min-w-0 flex-1 sm:max-w-[26.25rem]"
            >
              <SearchField
                label="Search students, staff, receipts"
                placeholder="Search students, staff…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </form>

            <div data-tour="account" className="ml-auto flex shrink-0 items-center gap-3">
              <span className={cn(
                  'hidden min-h-11 items-center rounded-full border border-line-strong bg-surface px-3.5 text-sm font-medium text-ink',
                  // Beside the AI panel there is less room: keep it for wide screens.
                  docked ? 'min-[100rem]:inline-flex' : 'md:inline-flex',
                )}>
                {termLabel}
              </span>
              <UserMenu />
            </div>
          </header>

          <main
            id="main"
            className="flex-1 px-4 phone:px-3 pb-32 pt-6 phone:pt-4 sm:px-6 lg:px-9 lg:pb-32 lg:pt-7"
          >
            {offline ? <OfflineState /> : null}
            {/* Hidden, not removed, while offline so anything typed is kept. */}
            <div hidden={offline}>
              {!canOpen(role, pathname) ? (
                // Teachers land on their own home instead of admin pages.
                <Navigate to={homeFor(role)} replace />
              ) : pageLoading ? (
                <EduosLoader label={`Loading ${current?.label ?? 'page'}`} />
              ) : (
                <Suspense fallback={<EduosLoader label="Loading page" />}>
                  <Outlet />
                </Suspense>
              )}
            </div>
          </main>
        </div>

        <MobileNav />
        {offline || role === 'teacher' ? null : <ProductTour />}
        {offline || role === 'teacher' ? null : <Assistant />}
      </div>
    </ToastProvider>
  )
}
