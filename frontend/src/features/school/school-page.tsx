import { Check, Copy, ImageUp, Pencil, Pipette } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { ChangeEvent } from 'react'
import {
  Card,
  CardHeader,
  CardRow,
  initialsOf,
  Pill,
  TextLink,
  UnderlineTabs,
} from '@/components/app/kit'
import { EditTermDialog } from '@/components/app/edit-term-dialog'
import { useNotify } from '@/components/app/toast'
import { Button } from '@/components/ui/button'
import { useOnboarding } from '@/features/onboarding/state'
import { KYC_ITEMS, kycApproved } from '@/lib/kyc'
import { usePageTitle } from '@/lib/use-page-title'
import { cn } from '@/lib/utils'
import { LEVELS, SCHOOL_DETAILS, TERMS } from './data'
import { CoverCropDialog } from './cover-crop-dialog'
import { EditProfileDialog } from './edit-profile-dialog'
import { readImageFile } from './image-file'
import { BillingTab, GradingTab } from './settings-tabs'
import { VerificationTab } from './verification-tab'

type Tab = 'profile' | 'calendar' | 'grading' | 'branding' | 'billing' | 'verification'

const TABS: { id: Tab; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'calendar', label: 'Calendar and terms' },
  { id: 'grading', label: 'Grading and scores' },
  { id: 'branding', label: 'Branding' },
  { id: 'billing', label: 'Plan and billing' },
  { id: 'verification', label: 'Verification' },
]

function isTab(value: string | null): value is Tab {
  return TABS.some((t) => t.id === value)
}

const SWATCHES = [
  { name: 'Forest', hex: '#14523A' },
  { name: 'Navy', hex: '#1E3A6E' },
  { name: 'Wine', hex: '#7A2234' },
  { name: 'Indigo', hex: '#3F3A8C' },
  { name: 'Teal', hex: '#0F5E66' },
  { name: 'Gold', hex: '#B8860B' },
]

const dots =
  'bg-[radial-gradient(rgba(255,255,255,0.16)_0.0938rem,transparent_0.0938rem)] bg-[length:1.125rem_1.125rem]'

export function SchoolPage() {
  usePageTitle('School')
  const { state, patchProfile, kycComplete } = useOnboarding()
  const notify = useNotify()
  const [params, setParams] = useSearchParams()
  const [picked, setPicked] = useState<Tab>('profile')
  // ?tab=verification opens a tab directly (locked buttons link here).
  const asked = params.get('tab')
  const requested = isTab(asked) ? asked : picked
  // The Verification tab goes away once everything is approved.
  const tab: Tab = requested === 'verification' && kycComplete ? 'profile' : requested
  function setTab(next: Tab) {
    setPicked(next)
    if (params.has('tab')) setParams({}, { replace: true })
  }
  const tabs = kycComplete
    ? TABS.filter((t) => t.id !== 'verification')
    : TABS.map((t) =>
        t.id === 'verification'
          ? {
              ...t,
              label: (
                <span className="inline-flex items-center gap-1.5">
                  {t.label}
                  <span className="grid min-w-5 place-items-center rounded-full bg-danger px-1.5 py-px text-xs font-bold tabular-nums text-white">
                    {KYC_ITEMS.length - kycApproved(state.kyc)}
                    <span className="sr-only"> items needed</span>
                  </span>
                </span>
              ),
            }
          : t,
      )
  // Say so when the last item is approved while the school is watching.
  const wasComplete = useRef(kycComplete)
  useEffect(() => {
    if (kycComplete && !wasComplete.current) {
      notify('Your school is verified', 'The verified badge now shows to parents.')
    }
    wasComplete.current = kycComplete
  }, [kycComplete, notify])
  const [editing, setEditing] = useState(false)
  const logoInput = useRef<HTMLInputElement>(null)
  const coverInput = useRef<HTMLInputElement>(null)
  /** Photo waiting in the crop dialog; the dialog is open while it's set. */
  const [cropSrc, setCropSrc] = useState<string | null>(null)
  // Logo and cover can be changed only from the Branding tab.
  const branding = tab === 'branding'

  async function upload(
    event: ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'cover',
  ) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      if (kind === 'cover') {
        // Covers go through the crop dialog before they're saved. Keep enough
        // detail to zoom in, but not the full camera resolution.
        setCropSrc(await readImageFile(file, { maxMb: 12, maxWidth: 2400 }))
        return
      }
      patchProfile({ logo: await readImageFile(file, { maxMb: 2, maxWidth: 512 }) })
      notify('Logo updated', 'Parents see it on the portal.')
    } catch (err) {
      notify('That image didn’t work', err instanceof Error ? err.message : undefined)
    }
  }

  const name = state.account.schoolName || 'Your school'
  const motto = state.profile.motto
  const place = [state.profile.city, state.profile.state].filter(Boolean).join(', ')

  return (
    <div className="flex flex-col gap-6 phone:gap-4">
      {/* From tablet up the title sits in the top bar (AppShell). */}
      <h1 className="font-display text-[2rem] leading-tight text-ink sm:hidden">School</h1>

      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div
          // From tablet width up the banner is the crop frame's exact shape
          // (6:1, COVER_ASPECT), so the saved cover shows exactly as framed.
          // Phones use a fixed height instead, which trims the sides.
          className="relative h-[7rem] sm:h-auto sm:aspect-[6/1]"
          style={{ backgroundColor: state.profile.color }}
        >
          {state.profile.cover ? (
            <img
              src={state.profile.cover}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <div aria-hidden="true" className={cn('absolute inset-0', dots)} />
          )}
          <input
            ref={coverInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => upload(e, 'cover')}
          />
          {branding ? (
            <Button
              size="sm"
              variant="secondary"
              className="animate-fade absolute right-3.5 top-3.5 min-h-11 border-0 bg-white/90"
              onClick={() => coverInput.current?.click()}
            >
              <ImageUp className="size-4" aria-hidden="true" />
              Change cover
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-end gap-5 phone:gap-4 px-7 phone:px-4 pb-5">
          <div className="relative z-[1] -mt-12 shrink-0">
            <SchoolLogo size="lg" />
            <input
              ref={logoInput}
              type="file"
              accept="image/png,image/jpeg,image/svg+xml,image/webp"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => upload(e, 'logo')}
            />
            {branding ? (
              <button
                type="button"
                onClick={() => logoInput.current?.click()}
                aria-label={state.profile.logo ? 'Change school logo' : 'Upload school logo'}
                title={state.profile.logo ? 'Change logo' : 'Upload logo'}
                className="animate-fade absolute -bottom-1.5 -right-1.5 grid size-9 place-items-center rounded-full border-[0.1875rem] border-white bg-brand-btn text-white shadow-[0_0.125rem_0.5rem_rgba(13,59,42,0.25)] transition-colors hover:bg-brand-deep focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/30"
              >
                <Pencil className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <div className="min-w-0 flex-[1_1_18.75rem]">
            <p className="flex items-center gap-2 font-display text-[1.9rem] leading-tight">
              {name}
              {kycComplete ? <VerifiedMark /> : null}
            </p>
            {motto ? (
              <p className="mt-0.5 text-[0.9375rem] italic text-ink-soft">{motto}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2 text-[0.8125rem] font-semibold">
            {state.profile.type ? (
              <span className="rounded-full bg-head px-3 py-1.5 text-ink-soft">
                {state.profile.type}
              </span>
            ) : null}
            {place ? (
              <span className="rounded-full bg-head px-3 py-1.5 text-ink-soft">
                {place}
              </span>
            ) : null}
            {kycComplete ? null : (
              <Link
                to="?tab=verification"
                className="rounded-full bg-[#FCEBD4] px-3 py-1.5 text-[#8A4B08] underline-offset-4 hover:underline"
              >
                Not verified yet
              </Link>
            )}
            <span className="rounded-full bg-brand-soft px-3 py-1.5 text-brand-btn">
              On EduOS since {joinedLabel(state.completedAt)}
            </span>
          </div>
        </div>
        <div data-tour="school-tabs" className="border-t border-line-soft px-1 sm:px-5">
          <UnderlineTabs
            value={tab}
            onChange={setTab}
            options={tabs}
            label="School sections"
            baseline={false}
          />
        </div>
      </section>

      {tab === 'profile' ? <ProfileTab onEdit={() => setEditing(true)} /> : null}
      {tab === 'calendar' ? <CalendarCard /> : null}
      {tab === 'branding' ? <BrandingTab /> : null}
      {tab === 'grading' ? <GradingTab /> : null}
      {tab === 'billing' ? <BillingTab /> : null}
      {tab === 'verification' && !kycComplete ? <VerificationTab /> : null}

      <EditProfileDialog open={editing} onOpenChange={setEditing} />
      <CoverCropDialog
        src={cropSrc}
        onOpenChange={(open) => {
          if (!open) setCropSrc(null)
        }}
        onPickAnother={() => coverInput.current?.click()}
        onSave={(url) => {
          patchProfile({ cover: url })
          setCropSrc(null)
          notify('Cover updated', 'Parents see it on the portal.')
        }}
      />
    </div>
  )
}

function ProfileTab({ onEdit }: { onEdit: () => void }) {
  const { state } = useOnboarding()
  const details: { k: string; v: string; copy?: boolean }[] = [
    { k: 'School ID', v: state.schoolId, copy: true },
    { k: 'School type', v: state.profile.type || 'Not set' },
    {
      k: 'Address',
      v:
        [SCHOOL_DETAILS.street, state.profile.city, state.profile.state && `${state.profile.state} State`]
          .filter(Boolean)
          .join(', '),
    },
    { k: 'Phone', v: state.account.phone || SCHOOL_DETAILS.phone },
    { k: 'Email', v: state.account.email || SCHOOL_DETAILS.email },
    { k: 'Proprietor', v: state.account.fullName || 'Not set' },
    { k: 'Principal', v: SCHOOL_DETAILS.principal },
    { k: 'Registration no.', v: SCHOOL_DETAILS.registration },
  ]

  return (
    <div className="grid items-start gap-5 phone:gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card>
        <CardHeader
          title="School details"
          action={
            <button
              type="button"
              onClick={onEdit}
              className="text-sm font-semibold text-brand-btn underline-offset-4 hover:text-brand-deep hover:underline"
            >
              Edit
            </button>
          }
        />
        {/* Rows follow the card's own width, not the screen's: label beside
            the value when there's room, label above it when the card is narrow. */}
        <dl className="@container">
          {details.map((d) => (
            <div
              key={d.k}
              className="grid grid-cols-1 gap-0.5 border-t border-line-soft py-2.5 text-[0.9375rem] @[22rem]:grid-cols-[8.125rem_minmax(0,1fr)] @[22rem]:gap-3 @[30rem]:grid-cols-[9.375rem_minmax(0,1fr)]"
            >
              <dt className="text-sm text-muted @[22rem]:text-[0.9375rem]">{d.k}</dt>
              {d.copy ? (
                <dd className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="whitespace-nowrap font-mono font-semibold tracking-wide">{d.v}</span>
                  <CopyButton value={d.v} label={d.k} />
                </dd>
              ) : (
                <dd className="min-w-0 font-medium [overflow-wrap:anywhere]">{d.v}</dd>
              )}
            </div>
          ))}
        </dl>
      </Card>

      <div className="flex min-w-0 flex-col gap-5 phone:gap-4">
        <CalendarCard />
        <Card className="gap-3.5">
          <CardHeader
            className="mb-0"
            title={`Classes · ${LEVELS.reduce((n, l) => n + l.arms.split(',').length, 0)} arms`}
            action={<TextLink to="/app/classes">Open Classes</TextLink>}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {LEVELS.map((l) => (
              <div
                key={l.name}
                className="flex flex-col gap-1 rounded-xl border border-line-soft p-3.5"
              >
                <p className="font-display text-xl">{l.name}</p>
                <p className="text-sm text-ink-soft">{l.arms}</p>
                <p className="text-[0.8125rem] text-muted">{l.count} students</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

function CalendarCard() {
  const { state } = useOnboarding()
  return (
    <Card>
      <CardHeader
        title={`Academic calendar · ${state.term.session || '2026/27'}`}
        action={
          <EditTermDialog
            trigger={
              <button
                type="button"
                className="text-sm font-semibold text-brand-btn underline-offset-4 hover:text-brand-deep hover:underline"
              >
                Manage terms
              </button>
            }
          />
        }
      />
      {TERMS.map((t) => (
        <CardRow key={t.name} className="py-3">
          <div>
            <p className="text-base font-semibold">{t.name}</p>
            <p className="text-sm text-muted">{t.dates}</p>
          </div>
          <Pill tone={t.tone}>{t.status}</Pill>
        </CardRow>
      ))}
    </Card>
  )
}

function BrandingTab() {
  const { state, patchProfile } = useOnboarding()
  const notify = useNotify()
  const [brand, setBrand] = useState(state.profile.color.toUpperCase())
  const [hexDraft, setHexDraft] = useState<string | null>(null)
  // Sender name on texts: the school name, letters and numbers only (max 11).
  const sender = (state.account.schoolName || 'EduOS').replace(/[^A-Za-z0-9]/g, '').slice(0, 11)
  const name = state.account.schoolName || 'Your school'
  const motto = state.profile.motto
  const ratio = contrastWithWhite(brand)
  const dirty = brand.toLowerCase() !== state.profile.color.toLowerCase()

  function setHex(value: string) {
    let v = value.trim().toUpperCase()
    if (v && !v.startsWith('#')) v = `#${v}`
    if (/^#[0-9A-F]{6}$/.test(v)) {
      setBrand(v)
      setHexDraft(null)
    } else {
      setHexDraft(v)
    }
  }

  async function eyedrop() {
    const Dropper = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper
    if (!Dropper) return
    try {
      const result = await new Dropper().open()
      if (/^#[0-9a-f]{6}$/i.test(result.sRGBHex)) setHex(result.sRGBHex)
    } catch {
      // Picker dismissed.
    }
  }

  return (
    <div className="grid items-start gap-5 phone:gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card className="gap-5 phone:gap-4">
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2.5 text-[0.9375rem] font-semibold">Brand colour</legend>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex gap-2">
              {SWATCHES.map((w) => {
                const on = w.hex === brand
                return (
                  <label key={w.hex} title={w.name} className="relative">
                    <input
                      type="radio"
                      name="brand"
                      className="peer sr-only"
                      checked={on}
                      onChange={() => {
                        setBrand(w.hex)
                        setHexDraft(null)
                      }}
                      aria-label={w.name}
                    />
                    <span
                      aria-hidden="true"
                      className="block size-[2.125rem] cursor-pointer rounded-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-ink"
                      style={{
                        backgroundColor: w.hex,
                        boxShadow: on ? `inset 0 0 0 3px #fff, 0 0 0 2px ${w.hex}` : undefined,
                      }}
                    />
                  </label>
                )
              })}
            </div>
            <label className="relative inline-flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[0.625rem] border border-line-strong bg-surface py-2 pl-2 pr-3 text-sm font-semibold focus-within:ring-4 focus-within:ring-brand-btn/20">
              <span
                aria-hidden="true"
                className="size-[1.625rem] rounded-full bg-[conic-gradient(#F00,#FF0,#0F0,#0FF,#00F,#F0F,#F00)]"
              />
              Custom colour
              <input
                type="color"
                value={brand}
                onChange={(event) => setHex(event.target.value)}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
              Hex
              <input
                value={hexDraft ?? brand}
                onChange={(event) => setHex(event.target.value)}
                className="h-10 w-28 rounded-lg border border-line-strong px-2.5 font-mono text-sm text-ink focus:border-brand-btn focus:outline-none"
              />
            </label>
            {'EyeDropper' in window ? (
              <button
                type="button"
                onClick={eyedrop}
                aria-label="Pick a colour from the screen"
                title="Eyedropper"
                className="grid size-10 place-items-center rounded-lg border border-line-strong bg-surface hover:bg-canvas"
              >
                <Pipette className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <p
            className={cn(
              'text-[0.8125rem]',
              ratio >= 4.5 ? 'text-brand-btn' : 'text-owe',
            )}
          >
            {ratio >= 4.5
              ? `✓ White text is easy to read on this colour (${ratio.toFixed(1)}:1)`
              : `! White text is hard to read on this colour (${ratio.toFixed(1)}:1). Buttons will use a darker shade.`}
          </p>
        </fieldset>

        <div className="flex justify-end gap-2.5 border-t border-line-soft pt-3.5">
          <Button
            variant="secondary"
            disabled={!dirty}
            onClick={() => setBrand(state.profile.color.toUpperCase())}
          >
            Discard
          </Button>
          <Button
            onClick={() => {
              patchProfile({ color: brand })
              notify('Branding saved', 'Your new colour is live across EduOS.')
            }}
          >
            Save branding
          </Button>
        </div>
      </Card>

      <section className="flex min-w-0 flex-col gap-3.5">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
          Live preview
        </p>
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="relative h-16" style={{ backgroundColor: brand }}>
            <div aria-hidden="true" className={cn('absolute inset-0 bg-[length:1rem_1rem]', dots)} />
          </div>
          <div className="flex items-end gap-3.5 px-5 phone:px-4 pb-4">
            <SchoolLogo size="sm" color={brand} />
            <div className="flex-1">
              <p className="font-display text-[1.2rem]">{name}</p>
              {motto ? (
                <p className="text-[0.8125rem] italic text-ink-soft">{motto}</p>
              ) : null}
            </div>
            <span className="text-xs font-semibold text-muted">Parent app</span>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center gap-3.5 px-5 phone:px-4 py-4">
            <span
              aria-hidden="true"
              className="grid size-[3.25rem] place-items-center rounded-xl border-2 font-display text-[1.2rem]"
              style={{ borderColor: brand, color: brand }}
            >
              {initialsOf(name)}
            </span>
            <div className="flex-1 text-center">
              <p
                className="font-display text-xl uppercase tracking-wide"
                style={{ color: brand }}
              >
                {name}
              </p>
              <p className="text-xs text-ink-soft">
                {[state.profile.city, state.profile.state].filter(Boolean).join(', ')}
                {motto ? ` · ${motto}` : ''}
              </p>
            </div>
            <span className="text-xs font-semibold text-muted">Report card</span>
          </div>
          <p
            className="px-5 phone:px-4 py-2 text-center text-[0.8125rem] font-bold uppercase tracking-[0.15em] text-white"
            style={{ backgroundColor: brand }}
          >
            {state.term.term || 'First'} term report · {state.term.session || '2026/27'}
          </p>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface px-4 py-3.5">
            <div className="flex items-center justify-between">
              <span className="font-display" style={{ color: brand }}>
                {name}
              </span>
              <span className="text-xs font-semibold text-muted">Receipt</span>
            </div>
            <div className="h-[0.1875rem] rounded-sm" style={{ backgroundColor: brand }} />
            <div className="flex justify-between text-[0.8125rem]">
              <span>GA-2026-0420</span>
              <strong>₦50,000</strong>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 rounded-2xl border border-line bg-surface px-4 py-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[0.8125rem] font-bold">{sender}</span>
              <span className="text-xs font-semibold text-muted">SMS</span>
            </div>
            <p className="rounded-xl bg-head px-2.5 py-2 text-[0.8125rem] leading-snug">
              Report cards for {state.term.term || 'First'} term are ready on the
              parent portal.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}

function SchoolLogo({
  size,
  color,
}: {
  size: 'sm' | 'md' | 'lg'
  color?: string
}) {
  const { state } = useOnboarding()
  const name = state.account.schoolName || 'Your school'
  const tint = color ?? state.profile.color
  const box = {
    lg: 'size-[6.5rem] rounded-[1.375rem] border-[0.1875rem] border-white text-[2.4rem] shadow-[0_0.25rem_0.875rem_rgba(13,59,42,0.16)]',
    md: 'size-16 rounded-[0.875rem] border border-line text-2xl',
    sm: 'relative z-[1] -mt-[1.875rem] size-16 rounded-[0.875rem] border-[0.1875rem] border-white text-[1.4rem] shadow-[0_0.1875rem_0.625rem_rgba(13,59,42,0.16)]',
  }[size]
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center overflow-hidden bg-white font-display',
        box,
      )}
      style={{ color: tint }}
    >
      {state.profile.logo ? (
        <img src={state.profile.logo} alt="" className="size-full object-cover" />
      ) : (
        initialsOf(name)
      )}
    </span>
  )
}

function VerifiedMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" role="img" aria-label="Verified school" className="shrink-0 text-brand-btn">
      <path d="M12 1.5l2.6 1.9 3.2-.1 1 3 2.6 1.9-1 3.1 1 3.1-2.6 1.9-1 3-3.2-.1L12 22.5l-2.6-1.9-3.2.1-1-3-2.6-1.9 1-3.1-1-3.1 2.6-1.9 1-3 3.2.1z" fill="currentColor" />
      <path d="M7.8 12.2l2.8 2.8 5.6-5.6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function joinedLabel(iso: string | null) {
  const d = iso ? new Date(iso) : new Date()
  return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
}

function contrastWithWhite(hex: string) {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 1.05 / (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] + 0.05)
}


/** Small copy button for IDs people read out or paste elsewhere. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(value)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
      }}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-[0.8125rem] font-semibold text-brand-btn transition-colors hover:bg-brand-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20"
    >
      {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}
