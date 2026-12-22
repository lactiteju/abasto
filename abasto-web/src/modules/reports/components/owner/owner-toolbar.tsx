import { NativeSelect } from '#/components/native-select'
import { Input } from '#/components/ui/input'
import { cn } from '#/lib/utils/cn'
import {
  filterSelect,
  toolbarControl,
} from '#/modules/reports/components/filter-controls'
import { FilterSelects } from '#/modules/reports/components/reports-header'
import { Segmented } from '#/modules/reports/components/segmented'
import { defaultExecutivePreset } from '#/modules/executive/lib/search'
import type { ExecutiveSearch } from '#/modules/executive/lib/search'
import type {
  PeriodPreset,
  ReportSupplier,
  ReportWarehouse,
} from '#/modules/reports/types/reports'

const presets: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'today', label: 'Hoy' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
  { value: 'custom', label: 'Personalizado' },
]

type OwnerToolbarProps = {
  preset: PeriodPreset
  search: ExecutiveSearch
  warehouses: Array<ReportWarehouse>
  suppliers: Array<ReportSupplier>
  onChange: (patch: Partial<ExecutiveSearch>) => void
  /**
   * A manager picks among their own warehouses only: no "all" choice, this
   * one is shown, and the select hides when there is just one.
   */
  managedWarehouseId?: string
}

/** The filter row of the dashboard: period, warehouse and supplier. */
export function OwnerToolbar({
  preset,
  search,
  warehouses,
  suppliers,
  onChange,
  managedWarehouseId,
}: OwnerToolbarProps) {
  const managed = managedWarehouseId !== undefined
  return (
    <>
      <Segmented
        label="Periodo"
        className="w-full md:w-auto"
        value={preset}
        options={presets}
        onChange={(value) =>
          onChange({
            periodo: value === defaultExecutivePreset ? undefined : value,
          })
        }
      />
      <FilterSelects>
        {(!managed || warehouses.length > 1) && (
          <NativeSelect
            aria-label="Almacén del reporte"
            value={managed ? managedWarehouseId : (search.almacen ?? '')}
            onChange={(event) =>
              onChange({ almacen: event.target.value || undefined })
            }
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
          value={search.proveedor ?? ''}
          onChange={(event) =>
            onChange({ proveedor: event.target.value || undefined })
          }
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
      {preset === 'custom' && (
        <div className="grid grid-cols-2 gap-3 text-[13px] text-ink-row md:flex md:basis-full md:flex-wrap">
          <label className="grid gap-1 md:flex md:items-center md:gap-2">
            Desde
            <Input
              type="date"
              value={search.desde ?? ''}
              onChange={(event) =>
                onChange({ desde: event.target.value || undefined })
              }
              className={cn(toolbarControl, 'w-full min-w-0 md:w-auto')}
            />
          </label>
          <label className="grid gap-1 md:flex md:items-center md:gap-2">
            Hasta
            <Input
              type="date"
              value={search.hasta ?? ''}
              onChange={(event) =>
                onChange({ hasta: event.target.value || undefined })
              }
              className={cn(toolbarControl, 'w-full min-w-0 md:w-auto')}
            />
          </label>
        </div>
      )}
    </>
  )
}
