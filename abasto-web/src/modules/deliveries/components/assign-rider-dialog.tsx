import { useState } from 'react'

import { LargeDialog } from '#/components/large-dialog'
import { NativeSelect } from '#/components/native-select'
import { useDeliveryOrderActions } from '#/modules/deliveries/hooks/use-delivery-orders'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { formatCents } from '#/modules/pricing/lib/money'

type Props = {
  warehouseId: string
  date: string
  orders: ReadonlyArray<{
    orderId: string
    customerName: string
    totalCents: number
  }>
  /** Free riders only: those with an open load in Repartos are left out. */
  riders: ReadonlyArray<{ id: string; name: string }>
  onClose: () => void
}

/** Gives the selected ready orders to one free rider; the route is computed on save. */
export function AssignRiderDialog({
  warehouseId,
  date,
  orders,
  riders,
  onClose,
}: Props) {
  const actions = useDeliveryOrderActions(warehouseId, date)
  const [riderId, setRiderId] = useState(riders[0]?.id ?? '')
  const total = orders.reduce((sum, o) => sum + o.totalCents, 0)
  return (
    <LargeDialog
      title="Asignar a repartidor"
      description="Se calcula la ruta más corta y los pedidos pasan a «Asignado»."
      onClose={onClose}
    >
      <p className="text-sm">
        {orders.length === 1 ? '1 pedido' : `${orders.length} pedidos`} ·{' '}
        {formatCents(total)} por cobrar
      </p>
      {riders.length ? (
        <label className="grid gap-1 text-sm font-[650] text-[#503f45]">
          Repartidor
          <NativeSelect
            value={riderId}
            onChange={(event) => setRiderId(event.target.value)}
          >
            {riders.map((rider) => (
              <option key={rider.id} value={rider.id}>
                {rider.name}
              </option>
            ))}
          </NativeSelect>
        </label>
      ) : (
        <p role="status" className="text-sm text-[#a1372e]">
          No hay repartidores libres: los que tienen un reparto en ruta se
          liquidan primero en Repartos.
        </p>
      )}
      <p className="text-xs text-[#9c898f]">
        ¿Llevará producto extra para vender en el camino? Asígnale la carga en{' '}
        <a href="/repartos" className="font-[650] text-ink-link">
          Repartos
        </a>{' '}
        después de asignar.
      </p>
      <div className="flex flex-wrap gap-3">
        <ActionButton
          tone="primary"
          disabled={actions.pending || !riderId}
          onClick={async () => {
            const done = await actions.assign(
              riderId,
              orders.map((o) => o.orderId),
            )
            if (done) onClose()
          }}
        >
          {actions.pending ? 'Calculando ruta…' : 'Asignar y calcular ruta'}
        </ActionButton>
        <ActionButton onClick={onClose}>Cancelar</ActionButton>
      </div>
    </LargeDialog>
  )
}
