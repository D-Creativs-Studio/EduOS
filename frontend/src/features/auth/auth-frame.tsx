import { useCallback, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AuthSwapContext, type SwapTo } from './auth-swap'

type Side = 'left' | 'right'

/**
 * A swap in progress:
 * - leaving: the old screen's content fades out while the panel heads to
 *   `target`; the route hasn't changed yet.
 * - entering: the new route has rendered; its content plays its entrance.
 */
type Swap = { target: Side; phase: 'leaving' | 'entering' }

/** Setup has the green rail on the left; sign-in has its panel on the right. */
const sideOf = (path: string): Side => (path.startsWith('/onboarding') ? 'left' : 'right')

/** The panel only exists from laptop width up, and only moves for people
    who haven't asked for reduced motion. */
const canAnimate = () =>
  window.matchMedia('(min-width: 64rem)').matches &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Old content fades out for this long before the route changes. */
const LEAVE_MS = 200
/** From the new route rendering until its entrance animations have finished. */
const SETTLE_MS = 1000

/**
 * Shared layout for sign-in and school setup. It owns the green panel's
 * background: one element that stays mounted and slides between the two
 * screens (transform only, so the GPU runs it even while React renders). The
 * pages draw their own panel text and form on top of it. See "Auth frame"
 * in index.css for the motion.
 */
export function AuthFrame() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const routeSide = sideOf(pathname)
  const [swap, setSwap] = useState<Swap | null>(null)
  const leaveTimer = useRef<number | undefined>(undefined)

  // Start the entrance in the same render the new route first appears in.
  // React Router commits route changes as a low-priority transition, so the
  // new page can render some time after navigate() resolves; starting any
  // earlier lets the panel snap back and the old page replay. This also
  // catches the browser's Back and Forward buttons, which change the route
  // without going through swapTo: the new page still enters, hidden at
  // first, while the panel slides across.
  const [seenPath, setSeenPath] = useState(pathname)
  if (pathname !== seenPath) {
    setSeenPath(pathname)
    const changedSide = routeSide !== sideOf(seenPath)
    if (swap?.phase === 'leaving' && routeSide === swap.target) {
      setSwap({ target: routeSide, phase: 'entering' })
    } else if (changedSide && canAnimate()) {
      setSwap({ target: routeSide, phase: 'entering' })
    } else if (swap?.phase === 'leaving') {
      setSwap(null)
    }
  }

  useEffect(() => {
    if (swap?.phase !== 'entering') return
    const t = window.setTimeout(() => setSwap(null), SETTLE_MS)
    return () => window.clearTimeout(t)
  }, [swap])

  useEffect(() => () => window.clearTimeout(leaveTimer.current), [])

  const swapTo = useCallback<SwapTo>(
    (to, before) => {
      const target = sideOf(to)
      if (!canAnimate() || target === routeSide) {
        before?.()
        navigate(to)
        return
      }
      window.clearTimeout(leaveTimer.current)
      setSwap({ target, phase: 'leaving' })
      const from = window.location.pathname
      leaveTimer.current = window.setTimeout(() => {
        // Back/Forward was pressed during the fade: that navigation wins.
        if (window.location.pathname !== from) return
        before?.()
        navigate(to)
      }, LEAVE_MS)
    },
    [navigate, routeSide],
  )

  const side = swap?.target ?? routeSide

  return (
    <AuthSwapContext.Provider value={swapTo}>
      <div className="contents" data-auth-phase={swap?.phase ?? 'idle'} data-auth-side={side}>
        <div aria-hidden="true" data-side={side} className="auth-panel-bg">
          {/* Plain colour and a soft glow only: this layer is stretched
              sideways as it moves, which nothing with lines would survive. */}
          <div className="absolute inset-0 bg-[radial-gradient(110%_70%_at_0%_0%,#11513a_0%,transparent_65%)]" />
        </div>
        <Outlet />
      </div>
    </AuthSwapContext.Provider>
  )
}
