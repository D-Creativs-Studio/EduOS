import { Check, Copy, Share2, Tablet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'

/** Shown instead of the app on phones. */
export function PhoneNotice() {
  const [copied, setCopied] = useState(false)
  const url = window.location.href
  const canShare = typeof navigator.share === 'function'

  return (
    <main className="flex min-h-svh flex-col bg-brand-deep px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-white">
      <Logo tone="light" />
      <div className="flex flex-1 flex-col justify-center py-10">
        <span className="grid size-16 place-items-center rounded-2xl bg-white/10 text-white">
          <Tablet className="size-8" aria-hidden="true" />
        </span>
        <h1 className="mt-6 font-display text-[2.1rem] leading-[1.08]">
          Please switch to a tablet
        </h1>
        <p className="mt-3 text-[0.9375rem] leading-relaxed text-white/75">
          EduOS is built for tablets and computers, where registers, broadsheets and fee lists
          have room to breathe. Open this page on a tablet or a computer to continue.
        </p>
        <div className="mt-8 flex flex-col gap-2.5">
          {canShare ? (
            <button
              type="button"
              onClick={() => void navigator.share({ title: 'EduOS', url }).catch(() => {})}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white font-semibold text-brand-deep focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
            >
              <Share2 className="size-4" aria-hidden="true" />
              Send this link to my tablet
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(url)
              setCopied(true)
              window.setTimeout(() => setCopied(false), 1800)
            }}
            className={
              canShare
                ? 'inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-white/25 font-semibold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/30'
                : 'inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-white font-semibold text-brand-deep focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40'
            }
          >
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? 'Link copied' : 'Copy link'}
          </button>
          <p role="status" className="sr-only">
            {copied ? 'Link copied' : ''}
          </p>
        </div>
      </div>
      <Link to="/" className="text-center text-sm font-semibold text-white/70 underline-offset-4 hover:text-white hover:underline">
        Back to the EduOS home page
      </Link>
    </main>
  )
}
