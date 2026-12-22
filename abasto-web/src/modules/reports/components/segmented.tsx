import type { ReactNode } from 'react'

import { cn } from '#/lib/utils/cn'
import { focusRing } from '#/modules/reports/components/report-buttons'

type SegmentedOption<T> = {
  value: T
  label: ReactNode
  /** Nothing behind it: dimmed until picked. */
  quiet?: boolean
}

type SegmentedProps<T> = {
  /** Accessible name of the group. */
  label: string
  value: T | null
  options: ReadonlyArray<SegmentedOption<T>>
  onChange: (value: T) => void
  disabled?: boolean
  className?: string
}

/** Single choice among a few options, as pressed buttons in one hairline box. */
export function Segmented<T extends string | null>({
  label,
  value,
  options,
  onChange,
  disabled,
  className,
}: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'inline-flex max-w-full overflow-x-auto rounded-[9px] border border-border bg-white p-[3px]',
        className,
      )}
    >
      {options.map((option) => {
        const selected = !disabled && value === option.value
        return (
          <button
            key={option.value ?? ''}
            type="button"
            aria-pressed={value === option.value}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              focusRing,
              'min-h-11 flex-auto rounded-md px-2.5 py-1.5 text-[13px] whitespace-nowrap focus-visible:ring-inset disabled:opacity-40 min-[820px]:min-h-9 min-[820px]:px-4',
              selected
                ? 'bg-secondary font-[650] text-secondary-foreground'
                : cn(
                    'enabled:hover:bg-muted',
                    option.quiet ? 'text-muted-foreground/70' : 'text-ink-row',
                  ),
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
