import { FilterTabs } from '#/components/filter-tabs'
import { SearchBox } from '#/components/search-box'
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
      <FilterTabs
        label="Filtrar por estado"
        options={orderStatusFilters.map((status) => ({
          value: status,
          label: status,
          count: counts[status],
        }))}
        value={filter}
        onChange={onFilter}
      />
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
