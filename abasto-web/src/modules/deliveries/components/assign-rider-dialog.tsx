import { Radio, RadioGroup, RadioIndicator } from '@ui-sdk/react/radio'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { LargeDialog } from '#/components/large-dialog'
import { useDeliveryPlan } from '#/modules/deliveries/hooks/use-delivery-plan'
import { useDeliveryOrderActions } from '#/modules/deliveries/hooks/use-delivery-orders'
import { riderOptions } from '#/modules/deliveries/lib/rider-options'
import type { EntregasOverview } from '#/modules/deliveries/services/entregas-overview'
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
  riders: EntregasOverview['riders']
  onAssigned: () => void
  onClose: () => void
}

/** Gives the selected ready orders to one free rider; the route is computed on save. */
export function AssignRiderDialog({
  warehouseId,
  date,
  orders,
  riders,
  onAssigned,
  onClose,
}: Props) {
  const actions = useDeliveryOrderActions(warehouseId, date)
  const plan = useDeliveryPlan(warehouseId, date, true)
  const options = riderOptions(riders, plan.data?.plan?.runs ?? [])
  const [picked, setPicked] = useState('')
  const available = options.filter(({ blocked }) => !blocked)
  const chosen = available.find(({ id }) => id === picked) ?? available.at(0)
  const total = orders.reduce((sum, o) => sum + o.totalCents, 0)
  const count = orders.length === 1 ? '1 pedido' : `${orders.length} pedidos`
  return (
    <LargeDialog
      title="Asignar a repartidor"
      description={`${count} · ${formatCents(total)} por cobrar`}
      onClose={onClose}
    >
      <p className="text-sm text-ink-muted">
        {orders.map(({ customerName }) => customerName).join(', ')}
      </p>
      {plan.isPending ? (
        <p role="status" className="text-sm text-ink-muted">
          Cargando repartidores…
        </p>
      ) : (
        <RadioGroup
          aria-label="Repartidor"
          value={chosen?.id ?? ''}
          onValueChange={(id) => id && setPicked(id)}
          className="grid gap-2"
        >
          {options.map((rider) => (
            <label
              key={rider.id}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[10px] border border-[#e8e1e3] bg-white px-4 py-2.5 transition-colors hover:bg-[#faf6f1] has-data-checked:border-[#5b2a86] has-data-checked:bg-[#f3edf8] has-data-disabled:cursor-default has-data-disabled:bg-[#faf8f6]"
            >
              <Radio
                value={rider.id}
                disabled={rider.blocked}
                className="flex size-5 shrink-0 items-center justify-center rounded-full border border-[#8f8389] bg-white outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#3b2251] data-checked:border-[#5b2a86] data-disabled:opacity-50"
              >
                <RadioIndicator className="size-2.5 rounded-full bg-[#5b2a86]" />
              </Radio>
              <span className="grid">
                <strong className="text-sm font-[650] text-ink-heading">
                  {rider.name}
                </strong>
                <span className="text-xs text-ink-muted">{rider.note}</span>
              </span>
            </label>
          ))}
        </RadioGroup>
      )}
      {!plan.isPending && !available.length && (
        <p role="status" className="text-sm text-[#a1372e]">
          {options.length
            ? 'Ningún repartidor está libre para este día.'
            : 'Este almacén no tiene repartidores activos.'}
        </p>
      )}
      <p className="text-xs text-ink-muted">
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
          disabled={actions.pending || plan.isPending || !chosen}
          onClick={async () => {
            if (!chosen) return
            const done = await actions.assign(
              chosen.id,
              orders.map((o) => o.orderId),
            )
            if (done) onAssigned()
          }}
        >
          {actions.pending
            ? 'Calculando ruta…'
            : chosen
              ? `Asignar a ${chosen.name}`
              : 'Asignar'}
        </ActionButton>
        <ActionButton onClick={onClose}>Cancelar</ActionButton>
      </div>
    </LargeDialog>
  )
}
