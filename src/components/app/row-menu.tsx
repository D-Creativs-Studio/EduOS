import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { MoreHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface RowAction {
  label: string
  onSelect: () => void
  danger?: boolean
}

/** The "⋯" menu at the end of a table row. */
export function RowMenu({
  label,
  actions,
}: {
  /** Accessible name, e.g. "More actions for Adaeze Nwosu". */
  label: string
  actions: RowAction[]
}) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          className="grid size-10 place-items-center rounded-lg border border-line bg-surface text-ink-soft transition-colors hover:bg-canvas focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-btn/20 data-[state=open]:bg-canvas"
        >
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-48 rounded-xl border border-line bg-surface p-1.5 shadow-panel"
        >
          {actions.map((action) => (
            <DropdownMenu.Item
              key={action.label}
              onSelect={action.onSelect}
              className={cn(
                'cursor-pointer rounded-lg px-3 py-2.5 text-sm outline-none data-[highlighted]:bg-canvas',
                action.danger ? 'text-[#B42318]' : 'text-ink',
              )}
            >
              {action.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
