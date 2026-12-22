import { ChevronDownIcon } from 'lucide-react'

import { Button } from '#/components/ui/button'
import { orderCode } from '#/modules/counter/lib/order-format'
import { RiderMenu } from '#/modules/deliveries/components/rider-menu'
import { useDeliveryActions } from '#/modules/deliveries/hooks/use-deliveries'
import type {
  CounterDeliveriesData,
  DeliveryRow,
} from '#/modules/deliveries/lib/delivery-inputs'

type OrderRiderProps = {
  delivery: DeliveryRow
  riders: CounterDeliveriesData['riders']
}

/** Who carries the delivery; the name opens the menu that changes the rider. */
export function OrderRider({ delivery, riders }: OrderRiderProps) {
  const actions = useDeliveryActions()
  return (
    <div
      className="flex"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <RiderMenu
        riders={riders}
        riderId={delivery.riderId}
        onAssign={(riderId) => void actions.assign(delivery.orderId, riderId)}
        trigger={
          <Button
            variant="ghost"
            disabled={actions.pending}
            aria-label={`Cambiar repartidor de ${orderCode(delivery.orderId)}: ${delivery.riderName}`}
            className="-ml-1.5 h-7 gap-1 px-1.5 text-xs font-semibold text-secondary-foreground max-md:h-11"
          >
            Reparte {delivery.riderName}
            <ChevronDownIcon className="size-3.5" aria-hidden />
          </Button>
        }
      />
    </div>
  )
}
