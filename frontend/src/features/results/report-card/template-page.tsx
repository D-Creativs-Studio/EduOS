import { ArrowLeft, ImageUp, Printer, X } from 'lucide-react'
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card, PageHeader, UnderlineTabs } from '@/components/app/kit'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { useOnboarding } from '@/features/onboarding/state'
import { readImageFile } from '@/features/school/image-file'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { PAPER_WIDTH, ReportCard } from './report-card'
import {
  DEFAULT_SETTINGS,
  SAMPLE,
  SECTIONS,
  loadSettings,
  storeSettings,
  type HeaderStyle,
  type ReportSettings,
} from './settings'

type Panel = 'design' | 'sections' | 'comments'
const PANELS: { id: Panel; label: string }[] = [
  { id: 'design', label: 'Design' },
  { id: 'sections', label: 'Sections' },
  { id: 'comments', label: 'Comments' },
]

const input =
  'w-full rounded-[10px] border border-line-strong bg-surface px-3 text-[0.9375rem] text-ink focus:border-brand-btn focus:outline-none focus:ring-4 focus:ring-brand-btn/15'

export function ReportCardTemplatePage() {
  usePageTitle('Report card template')
  const notify = useNotify()
  const { state } = useOnboarding()
  const [saved, setSaved] = useState(loadSettings)
  const [s, setS] = useState(saved)
  const [panel, setPanel] = useState<Panel>('design')
  const dirty = JSON.stringify(s) !== JSON.stringify(saved)

  const school = {
    name: state.account.schoolName || 'Your school',
    motto: state.profile.motto,
    place: [state.profile.city, state.profile.state && `${state.profile.state} State`].filter(Boolean).join(', '),
    logo: state.profile.logo,
    session: state.term.session || '2026/2027',
    term: state.term.term || 'First',
    nextTerm: 'Monday 5 January 2027',
  }

  const patch = (p: Partial<ReportSettings>) => setS((cur) => ({ ...cur, ...p }))

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      <PageHeader
        eyebrow={
          <Link to="/app/results" className="inline-flex items-center gap-1.5 font-semibold text-brand-btn hover:text-brand-deep">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Results
          </Link>
        }
        title="Report card template"
        subtitle="How every report card looks when it’s printed or sent to parents"
        actions={
          <>
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="size-4" aria-hidden="true" />
              Print sample
            </Button>
            <Button variant="secondary" disabled={!dirty} onClick={() => setS(saved)}>
              Discard
            </Button>
            <Button
              disabled={!dirty}
              onClick={() => {
                if (!storeSettings(s)) return notify('Couldn’t save', 'Try a smaller signature image.')
                setSaved(s)
                notify('Template saved', 'Report cards published from now on use it.')
              }}
            >
              Save template
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-5 phone:gap-4 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)]">
        <Card className="gap-4 px-0 pb-5 pt-1 phone:px-0 phone:pb-5 phone:pt-1">
          <div className="px-4">
            <UnderlineTabs value={panel} onChange={setPanel} options={PANELS} label="Template settings" />
          </div>
          <div className="flex flex-col gap-5 phone:gap-4 px-6 phone:px-4">
            {panel === 'design' ? <DesignPanel s={s} patch={patch} /> : null}
            {panel === 'sections' ? <SectionsPanel s={s} patch={patch} /> : null}
            {panel === 'comments' ? <CommentsPanel s={s} patch={patch} /> : null}
          </div>
          <div className="border-t border-line-soft px-6 phone:px-4 pt-4">
            <button
              type="button"
              onClick={() => setS(DEFAULT_SETTINGS)}
              className="text-sm font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline"
            >
              Reset to the EduOS default
            </button>
          </div>
        </Card>

        <section aria-label="Preview" className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-24">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">Live preview · A4</p>
            <p className="text-[0.8125rem] text-ink-soft">
              Sample: {SAMPLE.name}, {SAMPLE.className}
            </p>
          </div>
          <ScaledPaper>
            <ReportCard settings={s} school={school} />
          </ScaledPaper>
        </section>
      </div>
    </div>
  )
}

/** Shrinks the A4 page to fit the column, keeping its real proportions. */
function ScaledPaper({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ scale: 1, height: 0 })
  useEffect(() => {
    const o = outer.current
    const i = inner.current
    if (!o || !i) return
    const measure = () => {
      const scale = Math.min(1, o.clientWidth / PAPER_WIDTH)
      setSize({ scale, height: i.offsetHeight * scale })
    }
    const ro = new ResizeObserver(measure)
    ro.observe(o)
    ro.observe(i)
    measure()
    return () => ro.disconnect()
  }, [])
  return (
    <div
      ref={outer}
      className="overflow-hidden rounded-xl shadow-[0_1px_2px_rgba(13,59,42,0.08),0_8px_28px_rgba(13,59,42,0.12)] ring-1 ring-line"
      style={{ height: size.height || undefined }}
    >
      <div ref={inner} className="print-unscale origin-top-left" style={{ transform: `scale(${size.scale})`, width: PAPER_WIDTH }}>
        {children}
      </div>
    </div>
  )
}

/* ---------- Panels ---------- */

type PanelProps = { s: ReportSettings; patch: (p: Partial<ReportSettings>) => void }

const HEADERS: { id: HeaderStyle; label: string }[] = [
  { id: 'centred', label: 'Centred' },
  { id: 'left', label: 'Logo left' },
  { id: 'banner', label: 'Banner' },
]

function DesignPanel({ s, patch }: PanelProps) {
  return (
    <>
      <fieldset>
        <legend className="mb-2 text-[0.9375rem] font-semibold">Header</legend>
        <div className="grid grid-cols-3 gap-2">
          {HEADERS.map((h) => {
            const on = s.header === h.id
            return (
              <label
                key={h.id}
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-2.5 text-[0.8125rem] font-semibold has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-brand-btn/20',
                  on ? 'border-brand-btn bg-brand-soft text-brand-btn' : 'border-line text-ink-soft hover:border-line-strong',
                )}
              >
                <input type="radio" name="header" className="sr-only" checked={on} onChange={() => patch({ header: h.id })} />
                <HeaderSketch style={h.id} />
                {h.label}
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-[0.9375rem] font-semibold">Colour</legend>
        <div className="flex flex-col gap-2">
          {(
            [
              ['brand', 'School colour', 'Uses your brand colour from School › Branding'],
              ['mono', 'Black and white', 'Cheaper to print and photocopy'],
            ] as const
          ).map(([id, label, hint]) => (
            <label
              key={id}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-brand-btn/20',
                s.colour === id ? 'border-brand-btn bg-brand-soft' : 'border-line hover:border-line-strong',
              )}
            >
              <input type="radio" name="colour" className="sr-only" checked={s.colour === id} onChange={() => patch({ colour: id })} />
              <span
                aria-hidden="true"
                className={cn('size-6 shrink-0 rounded-full', id === 'brand' ? 'bg-brand-btn' : 'bg-ink')}
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-ink">{label}</span>
                <span className="block text-[0.8125rem] text-muted">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex flex-col gap-1.5">
        <span className="text-[0.9375rem] font-semibold">Report title</span>
        <input
          value={s.title}
          maxLength={32}
          onChange={(e) => patch({ title: e.target.value })}
          className={cn(input, 'h-11')}
        />
        <span className="text-[0.8125rem] text-muted">Shown in the bar under the school name, with the term and session.</span>
      </label>

      <p className="rounded-xl bg-head px-3.5 py-3 text-[0.8125rem] text-ink-soft">
        Score columns and grades come from{' '}
        <Link to="/app/school" className="font-semibold text-brand-btn hover:text-brand-deep">
          School › Grading and scores
        </Link>
        . The logo, name and motto come from your school profile.
      </p>
    </>
  )
}

function HeaderSketch({ style }: { style: HeaderStyle }) {
  const bar = 'h-1 rounded-full bg-current opacity-60'
  return (
    <span aria-hidden="true" className="flex h-12 w-full flex-col gap-1 overflow-hidden rounded-md border border-current/25 bg-surface p-1.5">
      <span
        className={cn(
          'flex items-center gap-1',
          style === 'centred' && 'justify-between',
          style === 'banner' && '-mx-1.5 -mt-1.5 bg-current/80 px-1.5 py-1.5',
        )}
      >
        <span className={cn('size-3 rounded-sm', style === 'banner' ? 'bg-white' : 'border border-current')} />
        <span className={cn('flex flex-1 flex-col gap-0.5', style === 'centred' && 'items-center')}>
          <span className={cn(bar, 'w-3/4', style === 'banner' && 'bg-white opacity-100')} />
          <span className={cn(bar, 'w-1/2 opacity-30', style === 'banner' && 'bg-white')} />
        </span>
        {style === 'centred' ? <span className="size-3" /> : null}
      </span>
      <span className="h-1.5 rounded-sm bg-current opacity-70" />
      <span className={cn(bar, 'opacity-20')} />
    </span>
  )
}

function SectionsPanel({ s, patch }: PanelProps) {
  const groups = ['Scores', 'Student', 'Extras'] as const
  return (
    <>
      {groups.map((g) => (
        <fieldset key={g}>
          <legend className="mb-1 text-xs font-bold uppercase tracking-[0.12em] text-muted">{g}</legend>
          {SECTIONS.filter((x) => x.group === g).map((x) => (
            <label key={x.key} className="flex cursor-pointer items-center justify-between gap-3 border-b border-line-soft py-2.5 last:border-b-0">
              <span className="min-w-0">
                <span className="block text-[0.9375rem] font-semibold text-ink">{x.label}</span>
                <span className="block text-[0.8125rem] text-muted">{x.hint}</span>
              </span>
              <Switch
                checked={s.show[x.key]}
                onCheckedChange={(v) => patch({ show: { ...s.show, [x.key]: v } })}
                aria-label={x.label}
              />
            </label>
          ))}
        </fieldset>
      ))}
    </>
  )
}

function CommentsPanel({ s, patch }: PanelProps) {
  const notify = useNotify()
  const file = useRef<HTMLInputElement>(null)

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      patch({ signature: await readImageFile(f, { maxMb: 2, maxWidth: 400 }) })
    } catch (err) {
      notify('That image didn’t work', err instanceof Error ? err.message : undefined)
    }
  }

  return (
    <>
      <label className="flex flex-col gap-1.5">
        <span className="text-[0.9375rem] font-semibold">Principal’s name</span>
        <input value={s.principalName} onChange={(e) => patch({ principalName: e.target.value })} className={cn(input, 'h-11')} />
      </label>

      <div className="flex flex-col gap-1.5">
        <span className="text-[0.9375rem] font-semibold">Principal’s signature</span>
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={upload} />
        {s.signature ? (
          <div className="flex items-center gap-3 rounded-xl border border-line px-3 py-2">
            <img src={s.signature} alt="Signature" className="h-10 max-w-[160px] flex-1 object-contain object-left" />
            <Button size="sm" variant="outline" onClick={() => file.current?.click()}>
              Replace
            </Button>
            <button
              type="button"
              aria-label="Remove signature"
              onClick={() => patch({ signature: null })}
              className="grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <Button variant="secondary" className="self-start" onClick={() => file.current?.click()}>
            <ImageUp className="size-4" aria-hidden="true" />
            Upload signature
          </Button>
        )}
        <span className="text-[0.8125rem] text-muted">A photo of the signature on white paper works best.</span>
      </div>

      <div className="flex flex-col gap-2.5 border-t border-line-soft pt-4">
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span>
            <span className="block text-[0.9375rem] font-semibold">Suggest the principal’s comment</span>
            <span className="block text-[0.8125rem] text-muted">Picked from the student’s average. The principal can still change it.</span>
          </span>
          <Switch checked={s.autoComment} onCheckedChange={(v) => patch({ autoComment: v })} aria-label="Suggest the principal’s comment" />
        </label>
        {s.autoComment
          ? s.comments.map((c, i) => (
              <div key={i} className="flex flex-col gap-1.5 rounded-xl border border-line-soft bg-canvas/60 p-3">
                <label className="flex items-center gap-2 text-[0.8125rem] font-semibold text-ink-soft">
                  Average
                  {i === s.comments.length - 1 ? (
                    <span className="text-ink">below {s.comments[i - 1]?.min ?? 100}%</span>
                  ) : (
                    <>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={c.min}
                        onChange={(e) => {
                          const n = Math.max(1, Math.min(100, Math.round(e.target.valueAsNumber || 0)))
                          patch({ comments: s.comments.map((x, j) => (j === i ? { ...x, min: n } : x)) })
                        }}
                        className={cn(input, 'h-8 w-16 px-2 text-sm tabular-nums')}
                      />
                      % and above
                    </>
                  )}
                </label>
                <textarea
                  rows={2}
                  value={c.text}
                  aria-label={`Comment for band ${i + 1}`}
                  onChange={(e) => patch({ comments: s.comments.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })}
                  className={cn(input, 'resize-y py-2 text-sm leading-relaxed')}
                />
              </div>
            ))
          : null}
      </div>

      <label className="flex flex-col gap-1.5 border-t border-line-soft pt-4">
        <span className="text-[0.9375rem] font-semibold">Note at the bottom</span>
        <textarea rows={2} value={s.footer} onChange={(e) => patch({ footer: e.target.value })} className={cn(input, 'resize-y py-2 text-sm leading-relaxed')} />
      </label>
    </>
  )
}
