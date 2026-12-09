import { forwardRef, type CSSProperties, type ReactNode } from 'react'
import { DEFAULT_BANDS, DEFAULT_SPLIT } from '@/features/school/data'
import { cn } from '@/lib/utils'
import { SAMPLE, type ReportSettings } from './settings'

/** A4 at 96dpi. The preview scales this; print uses it as-is. */
export const PAPER_WIDTH = 794

export interface SchoolInfo {
  name: string
  motto: string
  place: string
  logo: string | null
  session: string
  term: string
  nextTerm: string
}

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}
const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`
const short = (name: string) => name.match(/\(([^)]+)\)/)?.[1] ?? name
const gradeOf = (score: number) =>
  [...DEFAULT_BANDS].sort((a, b) => b.min - a.min).find((b) => score >= b.min) ?? DEFAULT_BANDS.at(-1)!

export const ReportCard = forwardRef<HTMLDivElement, { settings: ReportSettings; school: SchoolInfo }>(
  function ReportCard({ settings: s, school }, ref) {
    const show = s.show
    const rows = SAMPLE.subjects.map(([name, a, b, exam, pos, avg]) => {
      const total = a + b + exam
      return { name, parts: [a, b, exam], total, pos, avg, grade: gradeOf(total) }
    })
    const sum = rows.reduce((n, r) => n + r.total, 0)
    const average = sum / rows.length
    const overall = gradeOf(average)
    const principalComment = s.autoComment
      ? ([...s.comments].sort((a, b) => b.min - a.min).find((c) => average >= c.min)?.text ?? '')
      : ''
    const accent: CSSProperties = {
      ['--rc' as string]: s.colour === 'brand' ? 'var(--brand-btn)' : '#18231E',
      ['--rc-soft' as string]: s.colour === 'brand' ? 'var(--brand-soft)' : '#EEF0ED',
    }

    const mark = (
      <span
        className={cn(
          'grid size-[68px] shrink-0 place-items-center overflow-hidden rounded-xl font-display text-[24px]',
          s.header === 'banner' ? 'bg-white text-[var(--rc)]' : 'border-2 border-[var(--rc)] text-[var(--rc)]',
        )}
      >
        {school.logo ? (
          <img src={school.logo} alt="" className="size-full object-cover" />
        ) : (
          school.name
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
            .join('')
            .toUpperCase()
        )}
      </span>
    )
    const banner = s.header === 'banner'

    return (
      <div
        ref={ref}
        style={{ width: PAPER_WIDTH, ...accent }}
        className="report-card flex flex-col gap-4 bg-white px-10 pb-9 pt-8 text-[12.5px] leading-snug text-[#18231E]"
      >
        {/* Header */}
        <header
          className={cn(
            'flex items-center gap-5',
            s.header === 'centred' && 'justify-between',
            banner && '-mx-10 -mt-8 bg-[var(--rc)] px-10 py-6 text-white',
          )}
        >
          {mark}
          <div className={cn('min-w-0 flex-1', s.header === 'centred' && 'text-center')}>
            <p className={cn('font-display text-[26px] uppercase leading-tight tracking-wide', !banner && 'text-[var(--rc)]')}>
              {school.name}
            </p>
            <p className={cn('mt-0.5 text-[12px]', banner ? 'text-white/85' : 'text-[#4A5751]')}>
              {[school.place, school.motto && `“${school.motto}”`].filter(Boolean).join(' · ')}
            </p>
          </div>
          {s.header === 'centred' ? (
            show.photo ? <Photo /> : <span className="size-[68px] shrink-0" aria-hidden="true" />
          ) : show.photo ? (
            <Photo light={banner} />
          ) : null}
        </header>

        <p className="rounded-md bg-[var(--rc)] py-1.5 text-center text-[12px] font-bold uppercase tracking-[0.18em] text-white">
          {s.title || 'Report card'} · {school.term} term · {school.session} session
        </p>

        {/* Student */}
        <dl className="grid grid-cols-4 gap-x-4 gap-y-1.5 rounded-lg border border-[#E5E0D6] px-4 py-3">
          <Info k="Name" v={SAMPLE.name} wide />
          <Info k="Admission no." v={SAMPLE.admission} />
          <Info k="Class" v={SAMPLE.className} />
          <Info k="Gender" v={SAMPLE.gender} />
          <Info k="Age" v={`${SAMPLE.age} years`} />
          <Info k="No. in class" v={String(SAMPLE.inClass)} />
          {show.attendance ? (
            <Info k="Attendance" v={`${SAMPLE.daysPresent} of ${SAMPLE.daysOpen} days`} />
          ) : null}
        </dl>

        {/* Scores */}
        <table className="w-full border-collapse text-[12px]">
          <thead>
            <tr className="bg-[var(--rc-soft)] text-left text-[10.5px] font-bold uppercase tracking-wide text-[var(--rc)]">
              <Th className="w-[30%]">Subject</Th>
              {DEFAULT_SPLIT.map((p) => (
                <Th key={p.name} center>
                  {short(p.name)}
                  <span className="block font-semibold opacity-70">{p.max}</span>
                </Th>
              ))}
              <Th center>
                Total<span className="block font-semibold opacity-70">100</span>
              </Th>
              <Th center>Grade</Th>
              <Th>Remark</Th>
              {show.subjectPosition ? <Th center>Pos.</Th> : null}
              {show.classAverage ? <Th center>Class avg.</Th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-[#EEEAE2]">
                <Td className="font-semibold">{r.name}</Td>
                {r.parts.map((p, i) => (
                  <Td key={i} center>
                    {p}
                  </Td>
                ))}
                <Td center className="font-bold">
                  {r.total}
                </Td>
                <Td center className={cn('font-bold', r.grade.min < 40 && 'text-[#B4400B]')}>
                  {r.grade.grade}
                </Td>
                <Td>{r.grade.remark}</Td>
                {show.subjectPosition ? <Td center>{ordinal(r.pos)}</Td> : null}
                {show.classAverage ? <Td center className="text-[#4A5751]">{r.avg}</Td> : null}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="grid grid-cols-4 overflow-hidden rounded-lg border border-[#E5E0D6] text-center">
          <Summary k="Total score" v={`${sum} / ${rows.length * 100}`} />
          <Summary k="Average" v={`${average.toFixed(1)}%`} />
          <Summary k="Overall grade" v={`${overall.grade} · ${overall.remark}`} />
          {show.position ? (
            <Summary k="Position" v={`${ordinal(SAMPLE.position)} of ${SAMPLE.inClass}`} />
          ) : (
            <Summary k="Subjects taken" v={String(rows.length)} />
          )}
        </div>

        {show.affective || show.psychomotor ? (
          <div className="grid grid-cols-2 gap-4">
            {show.affective ? <Ratings title="Behaviour" items={SAMPLE.affective} /> : null}
            {show.psychomotor ? <Ratings title="Skills" items={SAMPLE.psychomotor} /> : null}
          </div>
        ) : null}

        {show.gradeKey ? (
          <p className="text-[10.5px] text-[#4A5751]">
            <span className="font-bold uppercase tracking-wide text-[var(--rc)]">Grade key </span>
            {[...DEFAULT_BANDS]
              .sort((a, b) => b.min - a.min)
              .map((b, i, all) => `${b.grade} ${b.min}–${i === 0 ? 100 : all[i - 1].min - 1}`)
              .join(' · ')}
            {show.affective || show.psychomotor ? ' · Ratings: 5 excellent, 1 poor' : ''}
          </p>
        ) : null}

        {/* Comments */}
        <div className="grid grid-cols-2 gap-4">
          <Comment
            title="Form teacher’s comment"
            text={SAMPLE.teacherComment}
            by={SAMPLE.teacher}
          />
          <Comment
            title="Principal’s comment"
            text={principalComment}
            placeholder="Written by the principal for each student."
            by={s.principalName}
            signature={s.signature}
          />
        </div>

        {show.fees || show.nextTerm ? (
          <div className="flex flex-wrap justify-between gap-3 rounded-lg bg-[var(--rc-soft)] px-4 py-2.5 text-[12px]">
            {show.nextTerm ? (
              <p>
                <span className="font-bold">Next term begins:</span> {school.nextTerm}
              </p>
            ) : null}
            {show.fees ? (
              <p>
                <span className="font-bold">Fees balance:</span>{' '}
                <span className="font-bold text-[#B4400B]">{naira(SAMPLE.feesOwed)}</span> · pay before
                resumption
              </p>
            ) : null}
          </div>
        ) : null}

        {s.footer ? <p className="text-center text-[10.5px] italic text-[#6B756F]">{s.footer}</p> : null}
      </div>
    )
  },
)

function Photo({ light }: { light?: boolean }) {
  return (
    <span
      className={cn(
        'grid h-[78px] w-[64px] shrink-0 place-items-center rounded-lg border text-[10px]',
        light ? 'border-white/40 bg-white/15 text-white/80' : 'border-[#D5D0C6] bg-[#F1EEE7] text-[#6B756F]',
      )}
    >
      <svg viewBox="0 0 24 24" className="size-8" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="8" r="4.2" />
        <path d="M3.5 21c.8-4.4 4.2-7 8.5-7s7.7 2.6 8.5 7z" />
      </svg>
    </span>
  )
}

function Info({ k, v, wide }: { k: string; v: string; wide?: boolean }) {
  return (
    <div className={cn('min-w-0', wide && 'col-span-2')}>
      <dt className="text-[10px] font-bold uppercase tracking-wide text-[#6B756F]">{k}</dt>
      <dd className="truncate font-semibold">{v}</dd>
    </div>
  )
}

function Th({ children, center, className }: { children: ReactNode; center?: boolean; className?: string }) {
  return <th className={cn('px-2 py-1.5 align-bottom', center && 'text-center', className)}>{children}</th>
}
function Td({ children, center, className }: { children: ReactNode; center?: boolean; className?: string }) {
  return <td className={cn('px-2 py-[5px] tabular-nums', center && 'text-center', className)}>{children}</td>
}

function Summary({ k, v }: { k: string; v: string }) {
  return (
    <div className="border-r border-[#E5E0D6] px-2 py-2 last:border-r-0">
      <p className="text-[10px] font-bold uppercase tracking-wide text-[#6B756F]">{k}</p>
      <p className="mt-0.5 font-display text-[15px] text-[var(--rc)]">{v}</p>
    </div>
  )
}

function Ratings({ title, items }: { title: string; items: [string, number][] }) {
  return (
    <div className="rounded-lg border border-[#E5E0D6] px-4 py-2.5">
      <p className="mb-1 text-[10.5px] font-bold uppercase tracking-wide text-[var(--rc)]">{title}</p>
      {items.map(([k, v]) => (
        <div key={k} className="flex items-center justify-between py-[3px]">
          <span>{k}</span>
          <span className="flex gap-1" aria-label={`${v} of 5`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <span
                key={i}
                className={cn('size-2.5 rounded-full', i <= v ? 'bg-[var(--rc)]' : 'bg-[#E5E0D6]')}
              />
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}

function Comment({
  title,
  text,
  placeholder,
  by,
  signature,
}: {
  title: string
  text: string
  placeholder?: string
  by: string
  signature?: string | null
}) {
  return (
    <div className="flex flex-col rounded-lg border border-[#E5E0D6] px-4 py-2.5">
      <p className="text-[10.5px] font-bold uppercase tracking-wide text-[var(--rc)]">{title}</p>
      <p className={cn('mt-1 min-h-[34px] flex-1', !text && 'italic text-[#6B756F]')}>{text || placeholder}</p>
      <div className="mt-2 flex items-end justify-between gap-3 border-t border-dashed border-[#D5D0C6] pt-1.5">
        <span className="font-semibold">{by}</span>
        {signature !== undefined ? (
          signature ? (
            <img src={signature} alt="Signature" className="h-8 max-w-[120px] object-contain" />
          ) : (
            <span className="text-[10.5px] text-[#6B756F]">Signature</span>
          )
        ) : null}
      </div>
    </div>
  )
}
