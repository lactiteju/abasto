import { StoreIcon, TruckIcon } from 'lucide-react'

import { cn } from '#/lib/utils/cn'
import { OrderRider } from '#/modules/counter/components/order-rider'
import { expiryLabel } from '#/modules/counter/lib/order-format'
import { deliveryDue, expiresSoon } from '#/modules/counter/lib/order-next-step'
import type {
  CounterDeliveriesData,
  DeliveryRow,
} from '#/modules/deliveries/lib/delivery-inputs'
import type { OrderSummary } from '#/modules/orders/services/order-reads'

type OrderFulfillmentProps = {
  order: OrderSummary
  /** Present while the delivery is open. */
  delivery?: DeliveryRow
  riders: CounterDeliveriesData['riders']
  now: Date
}

const urgent = 'font-semibold text-[#a1372e]'

/** How the order reaches the customer, and by when. */
export function OrderFulfillment({
  order,
  delivery,
  riders,
  now,
}: OrderFulfillmentProps) {
  const isDelivery = order.fulfillment === 'delivery'
  const Icon = isDelivery ? TruckIcon : StoreIcon
  const due = delivery && deliveryDue(delivery.deliveryDate, now)
  return (
    <div className="flex min-w-0 gap-2.5">
      <Icon size={17} aria-hidden className="mt-px shrink-0 text-avatar" />
      <div className="min-w-0 text-[13px] leading-normal text-ink-row">
        <span className="block font-medium">
          {isDelivery ? 'A domicilio' : 'Recoge en almacén'}
          {delivery?.status === 'En camino' && ' · En camino'}
        </span>
        {due && (
          <span
            className={cn('block text-xs text-ink-muted', due.late && urgent)}
          >
            {due.label}
          </span>
        )}
        {delivery && (
          <span className="block text-xs text-ink-muted">
            {delivery.address}
            {delivery.references && ` (${delivery.references})`}
            {' · '}
            <a
              href={`tel:${delivery.phone}`}
              className="whitespace-nowrap text-ink-link underline-offset-2 hover:underline"
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
            >
              {delivery.phone}
            </a>
            {' · '}
            <span className="whitespace-nowrap">{delivery.distanceKm} km</span>
          </span>
        )}
        {delivery?.riderId && (
          <OrderRider delivery={delivery} riders={riders} />
        )}
        {!isDelivery && order.status === 'Reservado' && (
          <span
            className={cn(
              'block text-xs text-ink-muted tabular-nums',
              expiresSoon(order.expiresAt, now) && urgent,
            )}
          >
            {expiryLabel(order.expiresAt, now)}
          </span>
        )}
      </div>
    </div>
  )
}
