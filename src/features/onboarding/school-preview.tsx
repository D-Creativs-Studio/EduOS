import { SchoolMark } from '@/components/brand/school-mark'
import { STARTER_WORKFLOWS } from '@/lib/workflows'
import { useOnboarding } from './state'

function Placeholder({ width }: { width: string }) {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-2 rounded-full bg-white/10"
      style={{ width }}
    />
  )
}

/**
 * A card on the onboarding rail that fills in as each step is saved,
 * so the school visibly takes shape during setup.
 */
export function SchoolPreview() {
  const { state, activeWorkflows, termComplete } = useOnboarding()
  const { account, profile, term } = state
  const name = account.schoolName.trim()
  const location = [profile.city, profile.state].filter(Boolean).join(', ')

  const rows = [
    {
      label: 'Location',
      value: location || null,
    },
    {
      label: 'Term',
      value: termComplete ? `${term.term} · ${term.session}` : null,
    },
    {
      label: 'Workflows',
      value: state.workflowsReviewed
        ? `${activeWorkflows} of ${STARTER_WORKFLOWS.length} on`
        : null,
    },
  ]

  return (
    <section
      aria-label="Your school so far"
      className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm"
    >
      <p className="text-[0.625rem] font-medium uppercase tracking-[0.2em] text-white/40">
        Your school so far
      </p>

      <div className="mt-3 flex items-center gap-3">
        <SchoolMark
          name={name || 'Your school'}
          logo={profile.logo}
          color={profile.color}
          className="ring-1 ring-white/15"
        />
        <div className="min-w-0 flex-1">
          {name ? (
            <p className="truncate text-sm font-semibold text-white">{name}</p>
          ) : (
            <Placeholder width="70%" />
          )}
          <p className="mt-1 truncate text-xs italic text-white/45">
            {profile.motto || (name ? 'No motto yet' : '')}
          </p>
        </div>
        <span
          aria-hidden="true"
          className="size-3 shrink-0 rounded-full ring-2 ring-white/15"
          style={{ backgroundColor: profile.color }}
        />
      </div>

      <dl className="mt-4 space-y-2 border-t border-white/10 pt-3">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 text-xs"
          >
            <dt className="text-white/40">{row.label}</dt>
            <dd className="min-w-0 truncate text-right font-medium text-white/80">
              {row.value ?? <Placeholder width="5rem" />}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
