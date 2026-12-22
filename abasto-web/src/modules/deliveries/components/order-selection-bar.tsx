import { CalendarClockIcon, CheckIcon, TruckIcon } from 'lucide-react'

import { selectionStep } from '#/modules/deliveries/lib/order-list-view'
import type { DeliveryOrderRow } from '#/modules/deliveries/services/delivery-orders'
import {
  ActionButton,
  TextLink,
} from '#/modules/inventory/components/action-button'
import { formatCents } from '#/modules/pricing/lib/money'

type Props = {
  orders: ReadonlyArray<DeliveryOrderRow>
  pending: boolean
  onReady: () => void
  onAssign: () => void
  onMove: () => void
  onClear: () => void
}

/** Pinned while orders are picked. The actions sit on the left, clear of the toasts. */
export function OrderSelectionBar({
  orders,
  pending,
  onReady,
  onAssign,
  onMove,
  onClear,
}: Props) {
  const step = selectionStep(orders)
  if (!step) return null
  const total = orders.reduce((sum, { totalCents }) => sum + totalCents, 0)
  return (
    <div
      role="region"
      aria-label="Pedidos elegidos"
      className="sticky bottom-4 z-20 mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-[#d9cbe5] bg-white p-3 shadow-[0_8px_24px_#2b1c3324]"
    >
      <div className="flex flex-row-reverse flex-wrap gap-2">
        <ActionButton disabled={pending} onClick={onMove}>
          <CalendarClockIcon size={17} aria-hidden />
          Cambiar día
        </ActionButton>
        {step === 'ready' ? (
          <ActionButton tone="primary" disabled={pending} onClick={onReady}>
            <CheckIcon size={17} aria-hidden />
            Marcar listos
          </ActionButton>
        ) : (
          <ActionButton tone="primary" disabled={pending} onClick={onAssign}>
            <TruckIcon size={17} aria-hidden />
            Asignar a repartidor
          </ActionButton>
        )}
      </div>
      <p aria-live="polite" className="text-sm text-ink-row tabular-nums">
        <strong className="font-[650] text-ink-heading">
          {orders.length === 1 ? '1 elegido' : `${orders.length} elegidos`}
        </strong>{' '}
        · {formatCents(total)}
        {step === 'assign' && ' · listos para asignar'}
      </p>
      <TextLink onClick={onClear}>Quitar selección</TextLink>
    </div>
  )
}
