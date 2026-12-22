import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import type { ComponentProps } from 'react'

import { NativeSelect } from '#/components/native-select'
import { Button } from '#/components/ui/button'
import { filterSelect } from '#/modules/reports/components/filter-controls'
import {
  FilterSelects,
  ReportsHeader,
} from '#/modules/reports/components/reports-header'
import { ActionButton } from '#/modules/reports/components/report-buttons'
import {
  allSuppliers,
  weekHeading,
} from '#/modules/reports/lib/rider-weekly-week'
import type {
  ReportSupplier,
  ReportWarehouse,
} from '#/modules/reports/types/reports'

type RiderWeeklyHeaderProps = {
  onView: ComponentProps<typeof ReportsHeader>['onView']
  weekStart: string
  /** Monday of the current week: the stepper cannot go past it. */
  currentWeek: string
  scope: string
  warehouses: Array<ReportWarehouse>
  suppliers: Array<ReportSupplier>
  warehouseId?: string
  /** Null: every supplier. */
  supplierId?: string | null
  busy: boolean
  canDownload: boolean
  error?: string
  onWeek: (step: 1 | -1) => void
  onWarehouse: (id: string) => void
  onSupplier: (id: string) => void
  onDownload: () => void
}

/** Heading of "Repartos": week stepper, filters and the Excel download. */
export function RiderWeeklyHeader({
  weekStart,
  currentWeek,
  onView,
  scope,
  warehouses,
  suppliers,
  warehouseId,
  supplierId,
  busy,
  canDownload,
  error,
  onWeek,
  onWarehouse,
  onSupplier,
  onDownload,
}: RiderWeeklyHeaderProps) {
  const step =
    'size-11 rounded-md text-ink-row disabled:opacity-40 min-[820px]:size-9'
  return (
    <ReportsHeader
      view="repartos"
      onView={onView}
      description={scope}
      error={error}
      actions={
        <ActionButton
          tone="primary"
          disabled={!canDownload || busy}
          onClick={onDownload}
        >
          {busy ? 'Generando…' : 'Descargar Excel'}
        </ActionButton>
      }
    >
      <div
        role="group"
        aria-label="Semana"
        className="flex items-center justify-between rounded-[9px] border border-border bg-white p-[3px] md:justify-start"
      >
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label="Semana anterior"
          className={step}
          onClick={() => onWeek(-1)}
        >
          <ChevronLeftIcon size={18} aria-hidden />
        </Button>
        <span
          aria-live="polite"
          className="min-w-[210px] px-2 text-center text-[13px] font-[650] text-ink-figure"
        >
          {weekHeading(weekStart)}
        </span>
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label="Semana siguiente"
          disabled={weekStart >= currentWeek}
          className={step}
          onClick={() => onWeek(1)}
        >
          <ChevronRightIcon size={18} aria-hidden />
        </Button>
      </div>
      <FilterSelects>
        {warehouses.length > 1 && (
          <NativeSelect
            aria-label="Almacén del reporte"
            value={warehouseId ?? ''}
            onChange={(event) => onWarehouse(event.target.value)}
            className={filterSelect}
          >
            {warehouses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </NativeSelect>
        )}
        <NativeSelect
          aria-label="Proveedor del reporte"
          value={supplierId ?? allSuppliers}
          onChange={(event) => onSupplier(event.target.value)}
          className={filterSelect}
        >
          <option value={allSuppliers}>Todos los proveedores</option>
          {suppliers.map((item) => (
            <option key={item.id} value={item.id}>
              {item.active ? item.name : `${item.name} (inactivo)`}
            </option>
          ))}
        </NativeSelect>
      </FilterSelects>
    </ReportsHeader>
  )
}
