import { useState } from 'react'

import { NativeSelect } from '#/components/native-select'
import { formatBpsPercent } from '#/modules/executive/lib/format'
import { defaultNonMovingDays } from '#/modules/executive/lib/search'
import type { ExecutiveSearch } from '#/modules/executive/lib/search'
import { NON_MOVING_DAYS } from '#/modules/executive/types/inventory'
import type {
  InventoryValue,
  NonMovingCapital,
} from '#/modules/executive/types/inventory'
import { formatCents } from '#/modules/pricing/lib/money'
import { Figure, Panel } from '#/modules/reports/components/owner/owner-panel'
import { TextLink } from '#/modules/reports/components/report-buttons'
import { shareBps } from '#/modules/reports/lib/owner-view'

type InventoryTodayProps = {
  inventory: InventoryValue
  nonMoving: NonMovingCapital
  onSearch: (patch: Partial<ExecutiveSearch>) => void
}

const topIdle = 5

/** Today's stock: what it is worth and what has stopped selling. */
export function InventoryToday({
  inventory,
  nonMoving,
  onSearch,
}: InventoryTodayProps) {
  const warehouses = [...inventory.warehouses].sort(
    (a, b) => b.valueCents - a.valueCents,
  )
  return (
    <Panel className="px-[18px] py-4">
      <h3 className="mb-2 text-[15px] font-[650] text-ink-figure">
        Inventario hoy
      </h3>
      <Figure
        label="Valor a costo"
        size="lg"
        value={formatCents(inventory.totalCents)}
      />
      {warehouses.length > 1 && (
        <ul className="mt-2.5 grid gap-[5px] text-[13px] text-ink-row">
          {warehouses.map((warehouse) => (
            <li key={warehouse.id} className="flex justify-between gap-2">
              <span>{warehouse.name}</span>
              <span className="tabular-nums">
                {formatCents(warehouse.valueCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <hr className="my-4 border-border" />
      <IdleStock
        nonMoving={nonMoving}
        inventoryCents={inventory.totalCents}
        onSearch={onSearch}
      />
    </Panel>
  )
}

function IdleStock({
  nonMoving,
  inventoryCents,
  onSearch,
}: {
  nonMoving: NonMovingCapital
  inventoryCents: number
  onSearch: (patch: Partial<ExecutiveSearch>) => void
}) {
  const [showAll, setShowAll] = useState(false)
  const sorted = [...nonMoving.rows].sort((a, b) => b.valueCents - a.valueCents)
  const rows = showAll ? sorted : sorted.slice(0, topIdle)
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[13px] font-[650] text-ink-figure">Sin venta</h4>
        <NativeSelect
          aria-label="Días sin venta"
          value={nonMoving.days}
          onChange={(event) => {
            const days = NON_MOVING_DAYS.find(
              (item) => item === Number(event.target.value),
            )
            onSearch({
              sinventa: days === defaultNonMovingDays ? undefined : days,
            })
          }}
          className="rounded-[9px] bg-white px-2 py-[3px] text-xs text-ink-row"
        >
          {NON_MOVING_DAYS.map((days) => (
            <option key={days} value={days}>
              en {days} días
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="mt-2 text-2xl leading-[1.15] font-bold tracking-[-0.8px] text-ink-figure tabular-nums">
        {formatCents(nonMoving.totalCents)}
      </div>
      <p className="mt-[3px] text-xs text-muted-foreground">
        {nonMoving.totalCents === 0
          ? 'Todo el inventario tuvo venta.'
          : `${formatBpsPercent(shareBps(nonMoving.totalCents, inventoryCents))} del inventario está detenido`}
      </p>
      {rows.length > 0 && (
        <ul className="mt-2.5 text-[13px] text-ink-row">
          {rows.map((row) => (
            <li
              key={`${row.warehouseId}-${row.productId}`}
              className="flex justify-between gap-3 border-t border-row-border py-[7px]"
            >
              <span className="min-w-0 truncate" title={row.name}>
                {row.name}
              </span>
              <span className="tabular-nums">
                {formatCents(row.valueCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {sorted.length > topIdle && (
        <TextLink
          className="mt-2 text-[13px]"
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? `Ver solo los ${topIdle} mayores`
            : `Ver los ${sorted.length} productos`}
        </TextLink>
      )}
    </>
  )
}
