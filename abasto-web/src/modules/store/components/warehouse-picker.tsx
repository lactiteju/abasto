import { NativeSelect } from '#/components/native-select'
import type { StoreWarehouse } from '#/modules/store/services/storefront'

type WarehousePickerProps = {
  warehouses: Array<StoreWarehouse>
  value: string
  onChange: (warehouseId: string) => void
}

/** Names the pickup warehouse. */
export function WarehousePicker({
  warehouses,
  value,
  onChange,
}: WarehousePickerProps) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[auto_auto_minmax(0,1fr)] sm:items-center sm:gap-x-4">
      <label
        htmlFor="warehouse"
        className="text-[14px] font-semibold text-st-plum-ink sm:whitespace-nowrap"
      >
        Recoges en
      </label>
      <NativeSelect
        id="warehouse"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-[10px] border-st-control bg-st-card px-3 text-[16px] font-semibold text-st-ink data-[size=default]:h-11 sm:min-w-64"
      >
        {warehouses.map((warehouse) => (
          <option key={warehouse.id} value={warehouse.id}>
            {warehouse.name}
          </option>
        ))}
      </NativeSelect>
      <p className="hidden text-[13.5px] leading-snug text-st-ink-soft sm:block">
        Precios y existencias de este almacén
      </p>
    </div>
  )
}
