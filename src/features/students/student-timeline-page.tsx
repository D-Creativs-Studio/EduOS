import { useSession } from '@/lib/session'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Card, CardRow, EmptyState, Pill, StatGrid, StatTile } from '@/components/app/kit'
import type { PillTone } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { useOnboarding } from '@/features/onboarding/state'
import { usePageTitle } from '@/lib/use-page-title'
import { findStudent } from './data'
import type { FeeStatus } from './data'

const FEE: Record<FeeStatus, { label: string; tone: PillTone }> = {
  paid: { label: 'Fees paid', tone: 'brand' },
  part: { label: 'Part paid', tone: 'amber' },
  owing: { label: 'Owing fees', tone: 'red' },
}

export function StudentTimelinePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const notify = useNotify()
  const { state } = useOnboarding()
  const student = findStudent(id)
  usePageTitle(student ? student.name : 'Student not found')
  const [requested, setRequested] = useState<Set<string>>(() => new Set())
  const teacher = useSession().role === 'teacher'

  if (!student) {
    return (
      <EmptyState
        illustration="search"
        title="We couldn’t find that student"
        body="They may have left the school, or the link is wrong."
        action={
          <Button asChild>
            <Link to="/app/students">Back to students</Link>
          </Button>
        }
      />
    )
  }

  const school = state.account.schoolName || 'this school'
  const first = student.name.split(' ')[0]
  const level = student.cls.split(' ')[0]
  const events = [
    { when: 'Nov 2026', title: `Top 5 in the ${level} leaderboard`, detail: `Term score ${student.score.toFixed(1)} across tests, assignments and projects` },
    { when: 'Jul 2026', title: 'Science fair: 2nd place', detail: 'Solar water heater project, team of 3' },
    { when: 'Sep 2025', title: `Joined ${school}`, detail: 'Transferred with full record from previous school' },
    { when: 'Jun 2025', title: 'BECE completed', detail: 'Previous school, Aba' },
    { when: 'Sep 2022', title: 'Started JSS1', detail: 'Previous school, Aba' },
  ]
  const docs = [
    { name: 'Testimonial', meta: 'Previous school · verified' },
    { name: 'JSS3 report card', meta: 'Third term 2024/25' },
    { name: 'BECE result slip', meta: '2025' },
    { name: 'Transfer letter', meta: 'Sep 2025' },
  ]

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <Link
        to="/app/students"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-brand-btn hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        All students
      </Link>

      <section className="flex flex-wrap items-center gap-5 phone:gap-4 rounded-2xl border border-line bg-surface p-6 phone:p-4">
        <span
          aria-hidden="true"
          className="grid size-[4.5rem] place-items-center rounded-full bg-[#DDF3E9] font-display text-[1.625rem] text-[#08513A]"
        >
          {student.name.split(' ').map((w) => w[0]).join('')}
        </span>
        <div className="min-w-0 flex-[1_1_16.25rem]">
          <h1 className="font-display text-[2rem] leading-tight text-ink">{student.name}</h1>
          <p className="mt-1 text-sm text-ink-soft">
            NLIN [NLIN] · {student.cls} · Record follows across schools
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            onClick={() => notify('Link copied', `Anyone with the link can view ${first}’s portfolio for 7 days.`)}
          >
            Share portfolio
          </Button>
          <Button onClick={() => navigate('/app/messages')}>Message parent</Button>
        </div>
      </section>

      <StatGrid>
        <StatTile label="Term score" value={student.score.toFixed(1)} note="First term 2026/27" />
        <StatTile
          label="Attendance"
          value={`${student.attendance}%`}
          valueTone={student.attendance < 85 ? 'owe' : 'ink'}
          note={student.attendance < 85 ? 'Below the 85% line' : 'This term'}
        />
        {teacher ? null : <StatTile
          label="Fees"
          value={<Pill tone={FEE[student.fee].tone} className="align-middle text-sm">{FEE[student.fee].label}</Pill>}
          note={
            student.fee === 'paid' ? (
              'Nothing to pay'
            ) : (
              <Link to="/app/fees?record=1" className="font-semibold text-brand-btn hover:underline">
                Record a payment
              </Link>
            )
          }
        />}
        <StatTile
          label="Parent"
          value={<span className="text-xl">{student.parent}</span>}
          note={student.phone ?? 'No phone on file'}
          noteTone={student.phone ? 'muted' : 'owe'}
        />
      </StatGrid>

      <div className="flex flex-wrap items-start gap-6 phone:gap-4">
        <Card className="flex-[3_1_27.5rem] gap-2 p-6 phone:p-4">
          <h2 className="mb-3 font-display text-xl text-ink">Timeline</h2>
          <ol>
            {events.map((e, i) => (
              <li key={e.when + e.title} className="flex gap-4">
                <span aria-hidden="true" className="flex flex-col items-center">
                  <span className="mt-[0.3125rem] size-3 rounded-full bg-brand-btn" />
                  {i < events.length - 1 ? <span className="min-h-10 w-0.5 flex-1 bg-line" /> : null}
                </span>
                <div className="pb-5">
                  <p className="text-xs font-semibold uppercase tracking-[0.0375rem] text-ink-soft">{e.when}</p>
                  <p className="mt-0.5 text-[0.9375rem] font-semibold">{e.title}</p>
                  <p className="mt-0.5 text-sm text-ink-soft">{e.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>

        <div className="flex min-w-0 flex-[2_1_18.75rem] flex-col gap-4">
          <Card className="p-6 phone:p-4">
            <h2 className="mb-2 font-display text-xl text-ink">Records archive</h2>
            {docs.map((d) => {
              const sent = requested.has(d.name)
              return (
                <CardRow key={d.name}>
                  <div>
                    <p className="text-sm font-semibold">{d.name}</p>
                    <p className="text-[0.8125rem] text-ink-soft">{d.meta}</p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={sent}
                    onClick={() => {
                      setRequested((cur) => new Set(cur).add(d.name))
                      notify('Copy on its way', `A verified ${d.name.toLowerCase()} is going to your email.`)
                    }}
                  >
                    {sent ? 'Sent' : 'Email me'}
                  </Button>
                </CardRow>
              )
            })}
          </Card>
          <p className="rounded-2xl bg-[#FCEBD4] p-5 phone:p-4 text-sm leading-relaxed text-[#5C3205]">
            No trip to the school. Verified copies go straight to your email, and the school is notified.
          </p>
        </div>
      </div>
    </div>
  )
}
