import { cn } from '#/lib/utils/cn'

type FilterTabsProps<T extends string> = {
  /** Accessible name of the group, e.g. «Filtrar por estado». */
  label: string
  options: ReadonlyArray<{ value: T; label: string; count: number }>
  value: T
  onChange: (value: T) => void
}

/** Underlined filters with their counts. */
export function FilterTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: FilterTabsProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex min-w-0 flex-1 gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-panel-border)] [scrollbar-width:none]"
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-sm text-ink-muted transition-colors hover:text-ink-heading focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
              active && 'border-primary font-[650] text-ink-heading',
            )}
          >
            {option.label}
            <span
              className={cn(
                'min-w-[22px] rounded-full bg-muted px-1.5 py-0.5 text-center text-xs tabular-nums',
                active && 'bg-primary text-brand-ink',
              )}
            >
              {option.count}
            </span>
          </button>
        )
      })}
    </div>
  )
}
