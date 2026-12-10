import { Suspense, lazy, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { EduosLoader } from '@/components/brand/eduos-loader'
import { SPLASH_MS } from '@/lib/loading'
import { AppShell } from '@/components/layout/app-shell'
import { SignInPage } from '@/features/auth/sign-in'
import { NotFoundPage } from '@/features/not-found/not-found-page'
import { OnboardingProvider } from '@/features/onboarding/context'
import { LandingPage } from '@/features/landing/landing-page'
import { OnboardingLayout } from '@/features/onboarding/onboarding-layout'
import { AccountStep } from '@/features/onboarding/steps/account'
import { ReadyStep } from '@/features/onboarding/steps/ready'
import { SessionStep } from '@/features/onboarding/steps/session'
import { VerifyStep } from '@/features/onboarding/steps/verify'
import { WorkflowsStep } from '@/features/onboarding/steps/workflows'

// Signed-in pages load on demand; the EduOS loader shows while they do.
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
const WorkflowsPage = lazy(() =>
  import('@/features/workflows/workflows-page').then((m) => ({
    default: m.WorkflowsPage,
  })),
)



function App() {
  // The splash is for the app; the public landing page shows straight away.
  const [booting, setBooting] = useState(() => window.location.pathname !== '/')
  useEffect(() => {
    if (!booting) return
    const timer = window.setTimeout(() => setBooting(false), SPLASH_MS)
    return () => window.clearTimeout(timer)
  }, [booting])

  return (
    <BrowserRouter>
      {booting ? <EduosLoader fullscreen /> : null}
      <OnboardingProvider>
        <Suspense fallback={<EduosLoader fullscreen />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />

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
              <Route path="fees" element={<FeesPage />} />
              <Route path="workflows" element={<WorkflowsPage />} />
              <Route path="approvals" element={<ApprovalsPage />} />
              <Route path="messages" element={<MessagesPage />} />
              <Route path="audit" element={<AuditPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>

            <Route path="*" element={<NotFoundPage standalone />} />
          </Routes>
        </Suspense>
      </OnboardingProvider>
    </BrowserRouter>
  )
}

export default App
