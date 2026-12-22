import { useState } from 'react'

import { LargeDialog } from '#/components/large-dialog'
import { Input } from '#/components/ui/input'
import { cn } from '#/lib/utils/cn'
import { useDeliveryOrderActions } from '#/modules/deliveries/hooks/use-delivery-orders'
import { addDays } from '#/modules/deliveries/lib/delivery-date'
import { dayLabel } from '#/modules/deliveries/lib/order-list-view'
import { formatPlanDate } from '#/modules/deliveries/lib/plan-view'
import type { DeliveryOrderRow } from '#/modules/deliveries/services/delivery-orders'
import { ActionButton } from '#/modules/inventory/components/action-button'

type Props = {
  warehouseId: string
  date: string
  today: string
  orders: ReadonlyArray<DeliveryOrderRow>
  onMoved: () => void
  onClose: () => void
}

/** Moves orders without a rider to another delivery day. */
export function MoveDayDialog({
  warehouseId,
  date,
  today,
  orders,
  onMoved,
  onClose,
}: Props) {
  const actions = useDeliveryOrderActions(warehouseId, date)
  const quick = [today, addDays(today, 1), addDays(today, 2)].filter(
    (day) => day !== date,
  )
  const [day, setDay] = useState(quick[0])
  const count = orders.length
  return (
    <LargeDialog
      title="Cambiar día de entrega"
      description={
        count === 1
          ? `Pedido de ${orders[0].customerName}.`
          : `${count} pedidos: ${orders.map((o) => o.customerName).join(', ')}.`
      }
      onClose={onClose}
    >
      <div
        role="group"
        aria-label="Nuevo día"
        className="flex flex-wrap items-center gap-2"
      >
        {quick.map((option) => (
          <ActionButton
            key={option}
            aria-pressed={option === day}
            className={cn(
              option === day &&
                'border-[#5b2a86] bg-[#f3edf8] text-ink-heading hover:bg-[#f3edf8]',
            )}
            onClick={() => setDay(option)}
          >
            {dayLabel(option, today)}
          </ActionButton>
        ))}
        <Input
          type="date"
          aria-label="Otro día"
          min={today}
          value={day}
          className="h-11 w-40 text-sm"
          onChange={(event) => event.target.value && setDay(event.target.value)}
        />
      </div>
      <p className="text-sm text-ink-muted">
        Quedan para el {formatPlanDate(day)}. Avísale al cliente si ya esperaba
        su pedido.
      </p>
      <div className="flex flex-wrap gap-3">
        <ActionButton
          tone="primary"
          disabled={actions.pending || day === date || day < today}
          onClick={async () => {
            const moved = await actions.moveToDay(
              orders.map(({ orderId }) => orderId),
              day,
            )
            if (moved) onMoved()
          }}
        >
          {count === 1 ? 'Cambiar día' : `Cambiar ${count} pedidos`}
        </ActionButton>
        <ActionButton onClick={onClose}>Cancelar</ActionButton>
      </div>
    </LargeDialog>
  )
}
