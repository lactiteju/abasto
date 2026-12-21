import { useState } from 'react'

import { ActionButton } from '#/modules/counter/components/action-button'
import { FieldSelect } from '#/modules/counter/components/form-controls'
import { deliveryDayLabel } from '#/modules/counter/lib/order-format'
import { useDeliveryActions } from '#/modules/deliveries/hooks/use-deliveries'
import type {
  CounterDeliveriesData,
  DeliveryRow,
} from '#/modules/deliveries/lib/delivery-inputs'
import { formatCents } from '#/modules/pricing/lib/money'

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'medium',
  timeStyle: 'short',
})

/**
 * Open home deliveries of the active warehouse: assign a rider, mark En camino
 * and Entregado (which charges the cash into the open drawer). Rendered only
 * while delivery is on (the loader sends nothing otherwise).
 */
export function DeliveriesPanel({ data }: { data: CounterDeliveriesData }) {
  const actions = useDeliveryActions()
  if (!data.deliveries.length) return null
  return (
    <section
      aria-label="Repartos a domicilio"
      className="mb-4 grid gap-2 rounded-xl border border-[#d6e4d8] bg-[#f7fbf7] p-4"
    >
      <h2 className="text-sm font-semibold text-[#503f45]">
        Repartos a domicilio ({data.deliveries.length})
      </h2>
      <ul className="grid gap-2">
        {data.deliveries.map((delivery) => (
          <DeliveryItem
            key={delivery.orderId}
            delivery={delivery}
            riders={data.riders}
            actions={actions}
          />
        ))}
      </ul>
    </section>
  )
}

function DeliveryItem({
  delivery,
  riders,
  actions,
}: {
  delivery: DeliveryRow
  riders: CounterDeliveriesData['riders']
  actions: ReturnType<typeof useDeliveryActions>
}) {
  const [riderId, setRiderId] = useState(delivery.riderId ?? '')
  const code = `PED-${delivery.orderId.slice(0, 8).toUpperCase()}`
  return (
    <li className="grid gap-2 rounded-lg bg-white px-3 py-2 text-[13px] text-[#37473c]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <span>
          <strong>{code}</strong> · {delivery.customerName} ·{' '}
          <span className="font-semibold">{delivery.status}</span>
          <span className="block text-[12px] text-[#91757e]">
            {delivery.address}
            {delivery.references ? ` (${delivery.references})` : ''} · Tel.{' '}
            {delivery.phone}
          </span>
          <span className="block text-[12px] font-semibold text-[#37473c]">
            Entrega: {deliveryDayLabel(delivery.deliveryDate)}
          </span>
          <span className="block text-[12px] text-[#91757e]">
            {dateFormat.format(new Date(delivery.createdAt))} ·{' '}
            {delivery.distanceKm} km · Envío {formatCents(delivery.feeCents)}
          </span>
        </span>
        <span className="text-right">
          <strong className="block tabular-nums">
            {formatCents(delivery.totalCents)}
          </strong>
          <span className="text-[12px] text-[#91757e]">
            {delivery.cashTenderedCents
              ? `Paga con ${formatCents(delivery.cashTenderedCents)}`
              : 'Importe exacto'}
          </span>
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {delivery.status !== 'Entregado' && (
          <>
            <FieldSelect
              aria-label={`Repartidor de ${code}`}
              className="w-48"
              value={riderId}
              onChange={(event) => setRiderId(event.target.value)}
            >
              <option value="">Sin repartidor</option>
              {riders.map((rider) => (
                <option key={rider.id} value={rider.id}>
                  {rider.name}
                </option>
              ))}
            </FieldSelect>
            <ActionButton
              disabled={
                actions.pending || !riderId || riderId === delivery.riderId
              }
              onClick={() => actions.assign(delivery.orderId, riderId)}
            >
              {delivery.riderId ? 'Cambiar repartidor' : 'Asignar'}
            </ActionButton>
          </>
        )}
        {delivery.status === 'Pendiente' && (
          <ActionButton
            tone="primary"
            disabled={actions.pending || !delivery.riderId}
            onClick={() => actions.onTheWay(delivery.orderId)}
          >
            En camino
          </ActionButton>
        )}
        {delivery.status === 'En camino' && (
          <ActionButton
            tone="primary"
            disabled={actions.pending}
            onClick={() => actions.delivered(delivery.orderId)}
          >
            Entregado y cobrado
          </ActionButton>
        )}
        <ActionButton
          disabled={actions.pending}
          onClick={() => actions.cancel(delivery.orderId)}
        >
          Cancelar
        </ActionButton>
      </div>
    </li>
  )
}
