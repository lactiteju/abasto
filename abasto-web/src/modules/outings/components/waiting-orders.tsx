import { PackageIcon } from 'lucide-react'

import { useDeliveryDays } from '#/modules/deliveries/hooks/use-delivery-orders'
import {
  dayChips,
  waitingTotal,
} from '#/modules/deliveries/lib/order-list-view'
import { ActionButton } from '#/modules/inventory/components/action-button'

type Props = {
  warehouseId: string
  onViewOrders: (date: string) => void
}

/** Orders nobody carries yet, one button per day; nothing when all have a rider. */
export function WaitingOrders({ warehouseId, onViewOrders }: Props) {
  const { data } = useDeliveryDays(warehouseId)
  const total = data ? waitingTotal(data.days) : 0
  if (!data || !total) return null
  return (
    <section
      aria-label="Pedidos sin repartidor"
      className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-panel-border bg-white p-3 pl-4"
    >
      <p className="flex min-w-0 flex-1 basis-60 items-center gap-2.5 text-sm text-ink-row">
        <PackageIcon size={18} aria-hidden className="shrink-0 text-avatar" />
        <span>
          <strong className="font-[650] text-ink-heading">
            {total === 1 ? '1 pedido' : `${total} pedidos`}
          </strong>{' '}
          {total === 1 ? 'espera' : 'esperan'} repartidor
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {dayChips(data, data.today)
          .filter(({ waiting }) => waiting > 0)
          .map(({ date, label, waiting, late }) => (
            <ActionButton
              key={date}
              className={late ? 'border-[#efc9c4] text-[#a1372e]' : undefined}
              onClick={() => onViewOrders(date)}
            >
              {label}: {waiting}
              {late && (waiting === 1 ? ' atrasado' : ' atrasados')}
            </ActionButton>
          ))}
      </div>
    </section>
  )
}
