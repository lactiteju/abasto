import { LargeDialog } from '#/components/large-dialog'
import { StopMarkForm } from '#/modules/deliveries/components/stop-mark-form'
import { useDeliveryOrderActions } from '#/modules/deliveries/hooks/use-delivery-orders'
import type { DeliveryOrderRow } from '#/modules/deliveries/services/delivery-orders'

type Props = {
  row: DeliveryOrderRow
  warehouseId: string
  date: string
  onClose: () => void
}

/** Staff fallback for exceptions: mark the stop when the rider cannot. */
export function CorrectStopDialog({ row, warehouseId, date, onClose }: Props) {
  const actions = useDeliveryOrderActions(warehouseId, date)
  if (!row.stop) return null
  return (
    <LargeDialog
      title={`Corregir: ${row.customerName}`}
      description="Solo para excepciones. Normalmente el repartidor marca la entrega desde su teléfono."
      onClose={onClose}
    >
      <StopMarkForm
        stop={{
          id: row.stop.id,
          totalCents: row.totalCents,
          cashTenderedCents: row.cashTenderedCents,
        }}
        disabled={actions.pending}
        onDelivered={async ({ stopId, cashReportedCents }) => {
          const done = await actions.markDelivered(stopId, cashReportedCents)
          if (done) onClose()
          return done
        }}
        onFailed={async ({ stopId, reason, action }) => {
          const done = await actions.markFailed(stopId, reason, action)
          if (done) onClose()
          return done
        }}
      />
    </LargeDialog>
  )
}
