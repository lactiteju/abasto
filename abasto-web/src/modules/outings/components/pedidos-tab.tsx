import { Link, useRouter } from '@tanstack/react-router'
import { TruckIcon } from 'lucide-react'

import { DayControls } from '#/modules/deliveries/components/day-controls'
import { DeliveryOrdersTab } from '#/modules/deliveries/components/delivery-orders-tab'
import { useDeliveryDays } from '#/modules/deliveries/hooks/use-delivery-orders'
import type { EntregasOverview } from '#/modules/deliveries/services/entregas-overview'
import { businessDate } from '#/modules/orders/services/clock'
import { WarehouseLocationPicker } from '#/modules/routes/components/warehouse-location-picker'

type Props = {
  overview: EntregasOverview
  date: string
  onDateChange: (date: string) => void
  onOuting: (runId: string) => void
}

/** Home delivery orders of one day, or why they cannot be planned yet. */
export function PedidosTab({ overview, date, onDateChange, onOuting }: Props) {
  const router = useRouter()
  const { warehouse } = overview
  if (!warehouse) return null
  if (!overview.enabled) {
    return (
      <div className="max-w-xl rounded-[12px] border border-dashed border-[#e6dfeb] bg-white p-5 text-sm text-ink-muted">
        <TruckIcon size={20} aria-hidden="true" className="mb-2" />
        <p className="mb-1 font-[650] text-ink-heading">
          El reparto a domicilio está desactivado.
        </p>
        Activa el reparto a domicilio en{' '}
        <Link to="/configuracion" className="font-[650] text-ink-link">
          Configuración
        </Link>{' '}
        para recibir pedidos y planear entregas.
      </div>
    )
  }
  if (warehouse.latitude === null || warehouse.longitude === null) {
    return (
      <WarehouseLocationPicker
        warehouseId={warehouse.id}
        warehouseName={warehouse.name}
        onSaved={() => void router.invalidate()}
      />
    )
  }
  return (
    <DayOrders
      warehouseId={warehouse.id}
      riders={overview.riders}
      date={date}
      onDateChange={onDateChange}
      onOuting={onOuting}
    />
  )
}

function DayOrders({
  warehouseId,
  riders,
  date,
  onDateChange,
  onOuting,
}: Omit<Props, 'overview'> & {
  warehouseId: string
  riders: EntregasOverview['riders']
}) {
  const days = useDeliveryDays(warehouseId).data ?? {
    today: businessDate(),
    days: [],
  }
  return (
    <>
      <DayControls days={days} date={date} onDateChange={onDateChange} />
      <DeliveryOrdersTab
        key={`${warehouseId}:${date}`}
        warehouseId={warehouseId}
        date={date}
        today={days.today}
        riders={riders}
        onOuting={onOuting}
        onDateChange={onDateChange}
      />
    </>
  )
}
