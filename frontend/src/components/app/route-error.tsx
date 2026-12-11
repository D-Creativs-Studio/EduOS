import { RotateCw } from 'lucide-react'
import { Link, isRouteErrorResponse, useRouteError } from 'react-router-dom'
import { Logo } from '@/components/brand/logo'
import { NoInternetPage } from '@/components/app/no-internet'
import { isChunkError, reloadForNewVersion } from '@/lib/chunk-reload'

/** Shown instead of React Router's developer error page. */
export function RouteError() {
  const error = useRouteError()
  const chunk = isChunkError(error)
  // A screen's code didn't download. With no connection, say so (and retry
  // when it's back); otherwise reload once for the latest version, and if
  // that already happened, the connection is the likely cause too.
  if (chunk && !navigator.onLine) return <NoInternetPage />
  if (chunk && reloadForNewVersion()) return null
  if (chunk) return <NoInternetPage />

  const missing = isRouteErrorResponse(error) && error.status === 404
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-canvas px-6 text-center">
      <Logo />
      <div className="max-w-md">
        <h1 className="font-display text-[2rem] leading-tight text-ink">
          {missing ? 'Page not found' : 'Something went wrong'}
        </h1>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-soft">
          {missing
            ? 'That link doesn’t go anywhere in EduOS.'
            : 'This page hit a problem. Reloading usually fixes it; your saved work is kept.'}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex h-11 items-center gap-2 rounded-[0.625rem] bg-brand-btn px-4 text-sm font-semibold text-white hover:bg-brand-deep focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/25"
        >
          <RotateCw className="size-4" aria-hidden="true" />
          Reload
        </button>
        <Link
          to="/app"
          reloadDocument
          className="inline-flex h-11 items-center rounded-[0.625rem] border border-line-strong bg-surface px-4 text-sm font-semibold text-ink hover:bg-canvas"
        >
          Go to Overview
        </Link>
      </div>
    </main>
  )
}
