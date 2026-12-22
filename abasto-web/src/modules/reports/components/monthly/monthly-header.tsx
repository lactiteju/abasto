import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import type { ComponentProps } from 'react'

import { NativeSelect } from '#/components/native-select'
import { Button } from '#/components/ui/button'
import { monthHeading } from '#/modules/reports/components/monthly/monthly-format'
import { filterSelect } from '#/modules/reports/components/filter-controls'
import {
  FilterSelects,
  ReportsHeader,
} from '#/modules/reports/components/reports-header'
import { ExcelMenu } from '#/modules/reports/components/monthly/monthly-excel-menu'
import { ActionButton } from '#/modules/reports/components/report-buttons'
import type {
  ReportSupplier,
  ReportWarehouse,
} from '#/modules/reports/types/reports'

export type MonthlyDownload = 'daily' | 'boxes' | 'pdf'

type MonthlyHeaderProps = {
  onView: ComponentProps<typeof ReportsHeader>['onView']
  month: string
  /** The current month: the stepper cannot go past it. */
  currentMonth: string
  scope: string
  warehouses: Array<ReportWarehouse>
  suppliers: Array<ReportSupplier>
  warehouseId?: string
  supplierId?: string
  /** A manager picks among their own warehouses only: no "all" choice. */
  managed: boolean
  busy: MonthlyDownload | null
  /** Nothing to download yet. */
  canDownload: boolean
  error?: string
  onMonth: (step: 1 | -1) => void
  onWarehouse: (id: string | undefined) => void
  onSupplier: (id: string | undefined) => void
  onDownload: (kind: MonthlyDownload) => void
}

/** Heading of "Resultados del mes": month stepper, filters and downloads. */
export function MonthlyHeader({
  month,
  currentMonth,
  onView,
  scope,
  warehouses,
  suppliers,
  warehouseId,
  supplierId,
  managed,
  busy,
  canDownload,
  error,
  onMonth,
  onWarehouse,
  onSupplier,
  onDownload,
}: MonthlyHeaderProps) {
  const step =
    'size-11 rounded-md text-ink-row disabled:opacity-40 min-[820px]:size-9'
  return (
    <ReportsHeader
      view="resultados"
      onView={onView}
      description={scope}
      error={error}
      actions={
        <>
          <ExcelMenu
            busy={busy === 'daily' || busy === 'boxes'}
            disabled={!canDownload || busy !== null}
            onDownload={onDownload}
          />
          <ActionButton
            disabled={!canDownload || busy !== null}
            onClick={() => onDownload('pdf')}
          >
            {busy === 'pdf' ? 'Generando…' : 'PDF'}
          </ActionButton>
        </>
      }
    >
      <div
        role="group"
        aria-label="Mes"
        className="flex items-center justify-between rounded-[9px] border border-border bg-white p-[3px] md:justify-start"
      >
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label="Mes anterior"
          className={step}
          onClick={() => onMonth(-1)}
        >
          <ChevronLeftIcon size={18} aria-hidden />
        </Button>
        <span
          aria-live="polite"
          className="min-w-[132px] px-2 text-center text-[13px] font-[650] text-ink-figure"
        >
          {monthHeading(month)}
        </span>
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label="Mes siguiente"
          disabled={month >= currentMonth}
          className={step}
          onClick={() => onMonth(1)}
        >
          <ChevronRightIcon size={18} aria-hidden />
        </Button>
      </div>
      <FilterSelects>
        {(!managed || warehouses.length > 1) && (
          <NativeSelect
            aria-label="Almacén del reporte"
            value={
              managed
                ? (warehouseId ?? warehouses.at(0)?.id ?? '')
                : (warehouseId ?? '')
            }
            onChange={(event) => onWarehouse(event.target.value || undefined)}
            className={filterSelect}
          >
            {!managed && <option value="">Todos los almacenes</option>}
            {warehouses.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </NativeSelect>
        )}
        <NativeSelect
          aria-label="Proveedor del reporte"
          value={supplierId ?? ''}
          onChange={(event) => onSupplier(event.target.value || undefined)}
          className={filterSelect}
        >
          <option value="">Todos los proveedores</option>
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
