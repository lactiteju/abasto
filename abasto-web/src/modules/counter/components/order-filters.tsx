import { SearchBox } from '#/components/search-box'
import { cn } from '#/lib/utils/cn'
import { orderStatusFilters } from '#/modules/counter/lib/order-status'
import type { StatusFilter } from '#/modules/counter/lib/order-status'

type OrderFiltersProps = {
  filter: StatusFilter
  counts: Record<StatusFilter, number>
  onFilter: (filter: StatusFilter) => void
  query: string
  onQuery: (query: string) => void
}

/** Status filters with their counts, and the search by customer or code. */
export function OrderFilters({
  filter,
  counts,
  onFilter,
  query,
  onQuery,
}: OrderFiltersProps) {
  return (
    <div className="mb-4 flex flex-col gap-3 tablet:flex-row tablet:items-end tablet:justify-between tablet:gap-6">
      <div
        role="group"
        aria-label="Filtrar por estado"
        className="flex min-w-0 flex-1 gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-panel-border)] [scrollbar-width:none]"
      >
        {orderStatusFilters.map((status) => {
          const active = filter === status
          return (
            <button
              key={status}
              type="button"
              aria-pressed={active}
              onClick={() => onFilter(status)}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-sm text-ink-muted transition-colors hover:text-ink-heading focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                active && 'border-primary font-[650] text-ink-heading',
              )}
            >
              {status}
              <span
                className={cn(
                  'min-w-[22px] rounded-full bg-muted px-1.5 py-0.5 text-center text-xs tabular-nums',
                  active && 'bg-primary text-brand-ink',
                )}
              >
                {counts[status]}
              </span>
            </button>
          )
        })}
      </div>
      <div className="flex tablet:w-72">
        <SearchBox
          value={query}
          onChange={onQuery}
          label="Buscar pedido"
          placeholder="Cliente o código de pedido"
        />
      </div>
    </div>
  )
}
