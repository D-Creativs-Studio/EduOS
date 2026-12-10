import * as ToastPrimitive from '@radix-ui/react-toast'
import { Check } from 'lucide-react'
import { createContext, useCallback, useContext, useState } from 'react'
import type { ReactNode } from 'react'

interface Notice {
  id: number
  title: string
  body?: string
}

type Notify = (title: string, body?: string) => void

const ToastContext = createContext<Notify>(() => {})

/** Show a short confirmation at the bottom centre of the screen. */
export function useNotify() {
  return useContext(ToastContext)
}

let seq = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [notices, setNotices] = useState<Notice[]>([])

  const notify = useCallback<Notify>((title, body) => {
    setNotices((current) => [...current.slice(-2), { id: ++seq, title, body }])
  }, [])

  return (
    <ToastContext.Provider value={notify}>
      <ToastPrimitive.Provider swipeDirection="down" duration={5000}>
        {children}
        {notices.map((notice) => (
          <ToastPrimitive.Root
            key={notice.id}
            onOpenChange={(open) => {
              if (!open) {
                setNotices((current) =>
                  current.filter((n) => n.id !== notice.id),
                )
              }
            }}
            className="animate-fade flex items-start gap-3 rounded-xl bg-brand-deep px-4 py-3.5 text-white shadow-panel"
          >
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-white/15">
              <Check className="size-3" strokeWidth={3} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <ToastPrimitive.Title className="text-sm font-semibold">
                {notice.title}
              </ToastPrimitive.Title>
              {notice.body ? (
                <ToastPrimitive.Description className="mt-0.5 text-[0.8125rem] text-white/75">
                  {notice.body}
                </ToastPrimitive.Description>
              ) : null}
            </div>
          </ToastPrimitive.Root>
        ))}
        <ToastPrimitive.Viewport className="fixed bottom-28 left-1/2 z-[60] flex w-[min(92vw,23.75rem)] -translate-x-1/2 flex-col gap-2 outline-none lg:bottom-6" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  )
}
