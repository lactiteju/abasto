import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { LargeDialog } from '#/components/large-dialog'
import { NativeSelect } from '#/components/native-select'
import { useDeliveryPlan } from '#/modules/deliveries/hooks/use-delivery-plan'
import { startedRiderIds } from '#/modules/deliveries/lib/plan-view'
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
  /** Free riders only: those with an open sale outing are left out. */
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
  const plan = useDeliveryPlan(warehouseId, date, true)
  const started = startedRiderIds(plan.data?.plan?.runs ?? [])
  const available = riders.filter(({ id }) => !started.has(id))
  const [picked, setPicked] = useState('')
  const riderId = available.some(({ id }) => id === picked)
    ? picked
    : (available[0]?.id ?? '')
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
      {available.length ? (
        <label className="grid gap-1 text-sm font-[650] text-[#503f45]">
          Repartidor
          <NativeSelect
            value={riderId}
            onChange={(event) => setPicked(event.target.value)}
          >
            {riders.map((rider) => (
              <option
                key={rider.id}
                value={rider.id}
                disabled={started.has(rider.id)}
              >
                {started.has(rider.id)
                  ? `${rider.name} (ya salió a repartir)`
                  : rider.name}
              </option>
            ))}
          </NativeSelect>
        </label>
      ) : (
        <p role="status" className="text-sm text-[#a1372e]">
          {riders.length
            ? 'Los repartidores libres ya iniciaron su recorrido de este día: ya no se les pueden agregar pedidos.'
            : 'No hay repartidores libres: los que tienen una venta en ruta se liquidan primero en Rutas › Salidas.'}
        </p>
      )}
      {started.size > 0 && available.length > 0 && (
        <p className="text-xs text-[#9c898f]">
          Quien ya marcó una entrega de este día no aparece disponible: su
          recorrido ya inició.
        </p>
      )}
      <p className="text-xs text-[#9c898f]">
        ¿Llevará producto extra para vender en el camino? Asígnale la carga en{' '}
        <Link
          to="/rutas"
          search={{ almacen: warehouseId }}
          className="font-[650] text-ink-link"
        >
          Rutas › Salidas
        </Link>{' '}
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
