import * as SelectPrimitive from '@radix-ui/react-select'
import { Check, ChevronDown } from 'lucide-react'
import { useId } from 'react'
import { cn } from '@/lib/utils'
import { Label } from './field'

export interface SelectOption {
  value: string
  label: string
}

interface SelectFieldProps {
  label: string
  value: string
  onValueChange: (value: string) => void
  options: readonly SelectOption[]
  placeholder?: string
  hint?: string
  error?: string
  id?: string
  className?: string
}

export function SelectField({
  label,
  value,
  onValueChange,
  options,
  placeholder = 'Select an option',
  hint,
  error,
  id,
  className,
}: SelectFieldProps) {
  const autoId = useId()
  const triggerId = id ?? autoId
  const describedBy = error
    ? `${triggerId}-error`
    : hint
      ? `${triggerId}-hint`
      : undefined

  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={triggerId}>{label}</Label>
      <SelectPrimitive.Root value={value} onValueChange={onValueChange}>
        <SelectPrimitive.Trigger
          id={triggerId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className="flex h-11 w-full items-center justify-between gap-3 rounded-[0.625rem] border border-line-strong bg-surface px-3.5 text-left text-[0.9375rem] text-ink transition-colors data-[placeholder]:text-muted/70 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/10 aria-invalid:border-danger"
        >
          {/* Long choices stay on one line and end in an ellipsis. */}
          <span className="min-w-0 flex-1 truncate">
            <SelectPrimitive.Value placeholder={placeholder} />
          </span>
          <SelectPrimitive.Icon className="shrink-0">
            <ChevronDown className="size-4 text-muted" aria-hidden="true" />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            className="z-50 max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-line bg-surface shadow-panel"
          >
            <SelectPrimitive.Viewport className="p-1.5">
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  className="relative flex cursor-pointer select-none items-center rounded-lg py-2 pl-3 pr-8 text-sm text-ink outline-none data-[highlighted]:bg-primary-soft data-[state=checked]:font-medium"
                >
                  <SelectPrimitive.ItemText>
                    {option.label}
                  </SelectPrimitive.ItemText>
                  <SelectPrimitive.ItemIndicator className="absolute right-2.5">
                    <Check className="size-4 text-primary" aria-hidden="true" />
                  </SelectPrimitive.ItemIndicator>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.Viewport>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {error ? (
        <p id={`${triggerId}-error`} className="text-[0.8125rem] text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${triggerId}-hint`} className="text-[0.8125rem] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  )
}
