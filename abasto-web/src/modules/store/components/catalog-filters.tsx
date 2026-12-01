import { cn } from '#/lib/utils/cn'

export type FacetOption = { value: string; label: string; count: number }

type FacetProps = {
  /** Visible group name and aria-label. */
  title: string
  options: Array<FacetOption>
  total: number
  value: string | undefined
  onChange: (value: string | undefined) => void
}

const chip =
  'min-h-11 shrink-0 rounded-full border px-4 text-[14px] font-semibold transition-colors duration-(--duration-hover) ease-(--ease-out) motion-reduce:transition-none'

/** One filter: a titled list in the desktop sidebar, a chip row on the phone. */
export function Facet({ title, options, total, value, onChange }: FacetProps) {
  const all: FacetOption = { value: '', label: 'Todas', count: total }
  const entries = [all, ...options]
  return (
    <>
      <section aria-label={title} className="hidden lg:block">
        <h2 className="mb-1.5 px-2.5 text-[13px] font-semibold text-st-muted">
          {title}
        </h2>
        <ul className="grid gap-0.5">
          {entries.map((option) => (
            <li key={option.value || 'all'}>
              <button
                type="button"
                className="st-facet"
                aria-pressed={(value ?? '') === option.value}
                onClick={() => onChange(option.value || undefined)}
              >
                <span className="truncate">{option.label}</span>
                <span className="st-facet-count">{option.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div
        role="group"
        aria-label={title}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] lg:hidden"
      >
        {entries.map((option) => {
          const pressed = (value ?? '') === option.value
          return (
            <button
              key={option.value || 'all'}
              type="button"
              aria-pressed={pressed}
              onClick={() => onChange(option.value || undefined)}
              className={cn(
                chip,
                pressed
                  ? 'border-st-plum bg-st-plum-tint text-st-plum-ink'
                  : 'border-st-line-strong bg-st-card text-st-ink-soft',
              )}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </>
  )
}

type HideSoldOutProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  className?: string
}

/** "Ocultar agotados" checkbox shared by the sidebar and the phone toolbar. */
export function HideSoldOutToggle({
  checked,
  onChange,
  className,
}: HideSoldOutProps) {
  return (
    <label
      className={cn(
        'flex min-h-11 cursor-pointer items-center gap-2.5 text-[14.5px] font-medium text-st-ink-soft',
        className,
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-5 shrink-0"
      />
      Ocultar agotados
    </label>
  )
}
