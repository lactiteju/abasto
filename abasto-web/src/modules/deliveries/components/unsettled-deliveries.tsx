import { WalletIcon } from 'lucide-react'

import {
  useSettleRider,
  useUnsettled,
} from '#/modules/deliveries/hooks/use-delivery-orders'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { formatCents } from '#/modules/pricing/lib/money'

/** One «Liquidar entregas» strip per rider whose delivered stops are not in the drawer yet. */
export function UnsettledDeliveries({
  warehouseId,
  className = '',
}: {
  warehouseId: string
  className?: string
}) {
  const unsettled = useUnsettled(warehouseId)
  const actions = useSettleRider(warehouseId)
  if (!unsettled.data?.length) return null
  return (
    <div className={`grid gap-3 ${className}`}>
      {unsettled.data.map((rider) => (
        <div
          key={rider.riderId}
          className="flex flex-wrap items-center gap-3 rounded-[10px] bg-[#fff0d1] p-3 text-sm text-[#7d5a14]"
        >
          <WalletIcon size={18} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {rider.riderName} entregó {rider.stops}{' '}
            {rider.stops === 1 ? 'pedido' : 'pedidos'} (
            {formatCents(rider.totalCents)}); reportó{' '}
            {formatCents(rider.reportedCents)}. Falta cobrarlos en caja.
          </span>
          <ActionButton
            disabled={actions.pending}
            onClick={() => void actions.settleRider(rider.riderId)}
          >
            Liquidar entregas
          </ActionButton>
        </div>
      ))}
    </div>
  )
}
