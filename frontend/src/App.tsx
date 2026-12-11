import { Suspense, lazy, useEffect, useState } from 'react'
import {
  Navigate,
  Outlet,
  Route,
  RouterProvider,
  createBrowserRouter,
  createRoutesFromElements,
  useLocation,
} from 'react-router-dom'
import { PhoneNotice } from '@/components/app/device-gate'
import { RouteError } from '@/components/app/route-error'
import { useIsPhone } from '@/lib/use-is-phone'
import { EduosLoader } from '@/components/brand/eduos-loader'
import { BOARD_SPLASH_MS, SPLASH_MS } from '@/lib/loading'
import { AuthFrame } from '@/features/auth/auth-frame'
import { NotFoundPage } from '@/features/not-found/not-found-page'
import { OnboardingProvider } from '@/features/onboarding/context'
import { LandingPage } from '@/features/landing/landing-page'
import { StartSetup } from '@/features/onboarding/start-setup'
import { BoardLock } from '@/features/board/board-lock'
import { loadAuthPages } from '@/features/auth/load-auth-pages'

// Sign-in and setup screens come from one shared file (see auth-pages.ts).
const SignInPage = lazy(() => loadAuthPages().then((m) => ({ default: m.SignInPage })))
const OnboardingLayout = lazy(() =>
  loadAuthPages().then((m) => ({ default: m.OnboardingLayout })),
)
const AccountStep = lazy(() => loadAuthPages().then((m) => ({ default: m.AccountStep })))
const VerifyStep = lazy(() => loadAuthPages().then((m) => ({ default: m.VerifyStep })))
const SessionStep = lazy(() => loadAuthPages().then((m) => ({ default: m.SessionStep })))
const WorkflowsStep = lazy(() => loadAuthPages().then((m) => ({ default: m.WorkflowsStep })))
const ReadyStep = lazy(() => loadAuthPages().then((m) => ({ default: m.ReadyStep })))

// Signed-in pages load on demand; the EduOS loader shows while they do.
// The shell itself (assistant, tour, menus) too, so the landing page stays light.
const AppShell = lazy(() =>
  import('@/components/layout/app-shell').then((m) => ({ default: m.AppShell })),
)
const DashboardPage = lazy(() =>
  import('@/features/dashboard/dashboard').then((m) => ({
    default: m.DashboardPage,
  })),
)
const ApprovalsPage = lazy(() =>
  import('@/features/approvals/approvals-page').then((m) => ({
    default: m.ApprovalsPage,
  })),
)
const AttendancePage = lazy(() =>
  import('@/features/attendance/attendance-page').then((m) => ({
    default: m.AttendancePage,
  })),
)
const TakeRegisterPage = lazy(() =>
  import('@/features/attendance/take-register-page').then((m) => ({
    default: m.TakeRegisterPage,
  })),
)
const AuditPage = lazy(() =>
  import('@/features/audit/audit-page').then((m) => ({ default: m.AuditPage })),
)
const ClassesPage = lazy(() =>
  import('@/features/classes/classes-page').then((m) => ({
    default: m.ClassesPage,
  })),
)
const ClassRegisterPage = lazy(() =>
  import('@/features/classes/class-register-page').then((m) => ({
    default: m.ClassRegisterPage,
  })),
)
const FeesPage = lazy(() =>
  import('@/features/fees/fees-page').then((m) => ({ default: m.FeesPage })),
)
const MessagesPage = lazy(() =>
  import('@/features/messages/messages-page').then((m) => ({
    default: m.MessagesPage,
  })),
)
const ReportCardTemplatePage = lazy(() =>
  import('@/features/results/report-card/template-page').then((m) => ({
    default: m.ReportCardTemplatePage,
  })),
)
const StaffProfilePage = lazy(() =>
  import('@/features/staff/profile-page').then((m) => ({
    default: m.StaffProfilePage,
  })),
)
const StaffRegisterPage = lazy(() =>
  import('@/features/staff/register-page').then((m) => ({
    default: m.StaffRegisterPage,
  })),
)
const ResultsPage = lazy(() =>
  import('@/features/results/results-page').then((m) => ({
    default: m.ResultsPage,
  })),
)
const SchoolPage = lazy(() =>
  import('@/features/school/school-page').then((m) => ({
    default: m.SchoolPage,
  })),
)
const StaffPage = lazy(() =>
  import('@/features/staff/staff-page').then((m) => ({ default: m.StaffPage })),
)
const StudentTimelinePage = lazy(() =>
  import('@/features/students/student-timeline-page').then((m) => ({
    default: m.StudentTimelinePage,
  })),
)
const StudentsPage = lazy(() =>
  import('@/features/students/students-page').then((m) => ({
    default: m.StudentsPage,
  })),
)
const TeachPage = lazy(() =>
  import('@/features/teach/teach-page').then((m) => ({ default: m.TeachPage })),
)
const BoardPage = lazy(() =>
  import('@/features/board/board-page').then((m) => ({ default: m.BoardPage })),
)
const PlayPage = lazy(() =>
  import('@/features/board/play-page').then((m) => ({ default: m.PlayPage })),
)
const WorkflowsPage = lazy(() =>
  import('@/features/workflows/workflows-page').then((m) => ({
    default: m.WorkflowsPage,
  })),
)



/** Pages that are still loading show the EduOS loader. */
function RootLayout() {
  const phone = useIsPhone()
  const { pathname } = useLocation()
  // Phones get the landing page and the class quiz only; the app asks for a tablet.
  if (phone && pathname !== '/' && pathname !== '/play') return <PhoneNotice />
  return (
    <Suspense fallback={<EduosLoader fullscreen brand={pathname === '/board' ? 'boardos' : 'eduos'} />}>
      <Outlet />
    </Suspense>
  )
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <Route element={<RootLayout />} errorElement={<RouteError />}>
      <Route path="/" element={<LandingPage />} />

      <Route path="/onboarding/new" element={<StartSetup />} />
      {/* Sign-in and setup share one frame, so the green panel can slide
          between them. */}
      <Route element={<AuthFrame />}>
        <Route path="/onboarding" element={<OnboardingLayout />}>
          <Route index element={<Navigate to="account" replace />} />
          <Route path="account" element={<AccountStep />} />
          <Route path="verify" element={<VerifyStep />} />
          {/* The profile step moved to the School page; keep old links working. */}
          <Route path="profile" element={<Navigate to="/onboarding/session" replace />} />
          <Route path="session" element={<SessionStep />} />
          <Route path="workflows" element={<WorkflowsStep />} />
          <Route path="ready" element={<ReadyStep />} />
        </Route>

        <Route path="/signin" element={<SignInPage />} />
      </Route>

      <Route path="/app" element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="school" element={<SchoolPage />} />
        <Route path="students" element={<StudentsPage />} />
        <Route path="students/:id" element={<StudentTimelinePage />} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="staff/register" element={<StaffRegisterPage key="new" />} />
        <Route path="staff/:id" element={<StaffProfilePage />} />
        <Route path="staff/:id/edit" element={<StaffRegisterPage key="edit" />} />
        <Route path="classes" element={<ClassesPage />} />
        <Route path="classes/:name" element={<ClassRegisterPage />} />
        <Route path="attendance" element={<AttendancePage />} />
        <Route path="attendance/take" element={<TakeRegisterPage />} />
        <Route path="results" element={<ResultsPage />} />
        <Route path="results/template" element={<ReportCardTemplatePage />} />
        <Route path="teach" element={<TeachPage />} />
        <Route path="fees" element={<FeesPage />} />
        <Route path="workflows" element={<WorkflowsPage />} />
        <Route path="approvals" element={<ApprovalsPage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* BoardOS runs full screen on the classroom board, outside the app frame. */}
      <Route
        path="/board"
        element={
          <BoardLock>
            <BoardPage />
          </BoardLock>
        }
      />
      {/* Students join a BoardOS quiz here, on any device. */}
      <Route path="/play" element={<PlayPage />} />

      <Route path="*" element={<NotFoundPage standalone />} />
    </Route>,
  ),
)

function App() {
  // The splash is for the app; the public landing page shows straight away.
  // BoardOS gets its own short splash; the quiz join screen, none.
  const [start] = useState(() => window.location.pathname)
  const board = start === '/board'
  const [booting, setBooting] = useState(() => !['/', '/play'].includes(start))
  useEffect(() => {
    if (!booting) return
    const timer = window.setTimeout(() => setBooting(false), board ? BOARD_SPLASH_MS : SPLASH_MS)
    return () => window.clearTimeout(timer)
  }, [booting, board])

  return (
    <>
      {booting ? <EduosLoader fullscreen brand={board ? 'boardos' : 'eduos'} /> : null}
      <OnboardingProvider>
        <RouterProvider router={router} />
      </OnboardingProvider>
    </>
  )
}

export default App
