import { RowActionsMenu } from '#/components/row-actions-menu'
import type { RowMenuItem } from '#/components/row-actions-menu'
import { orderCode } from '#/modules/counter/lib/order-format'
import { isEditable } from '#/modules/deliveries/lib/order-stage'
import type { DeliveryOrderRow } from '#/modules/deliveries/services/delivery-orders'
import { ActionButton } from '#/modules/inventory/components/action-button'

type OnRow = (row: DeliveryOrderRow) => void

export type OrderHandlers = {
  onProducts: OnRow
  onAssign: OnRow
  onReady: (row: DeliveryOrderRow, ready: boolean) => void
  onMove: OnRow
  onCorrect: OnRow
  onUnassign: OnRow
  /** Opens the outing that carries the order, on the Salidas map. */
  onOuting: (runId: string) => void
}

type Props = OrderHandlers & { row: DeliveryOrderRow; pending: boolean }

const stepButton =
  'min-h-10 border-transparent bg-secondary px-3.5 py-2 text-[13px] text-secondary-foreground hover:bg-[#e6daf0] hover:text-secondary-foreground max-md:min-h-11'

/** The next step of a delivery order as one button, and the rest in its «⋯» menu. */
export function DeliveryOrderActions({ row, pending, ...on }: Props) {
  const code = orderCode(row.orderId)
  const { kind } = row.stage
  const step =
    kind === 'review'
      ? { label: 'Revisar', run: () => on.onProducts(row) }
      : kind === 'ready'
        ? { label: 'Asignar', run: () => on.onAssign(row) }
        : (kind === 'assigned' || kind === 'on-route') && row.runId
          ? { label: 'Ver en mapa', run: () => on.onOuting(row.runId ?? '') }
          : null
  return (
    <div
      className="flex items-center justify-end gap-2"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {step && (
        <ActionButton
          className={stepButton}
          aria-label={`${step.label} ${code}`}
          onClick={step.run}
        >
          {step.label}
        </ActionButton>
      )}
      <RowActionsMenu
        label={`Acciones de ${code}`}
        items={menuItems(row, pending, on)}
      />
    </div>
  )
}

function menuItems(
  row: DeliveryOrderRow,
  pending: boolean,
  on: OrderHandlers,
): RowMenuItem[] {
  const items: RowMenuItem[] = [
    {
      key: 'products',
      label: 'Ver productos',
      onSelect: () => on.onProducts(row),
    },
  ]
  if (isEditable(row.stage)) {
    const ready = row.stage.kind === 'ready'
    items.push(
      {
        key: 'ready',
        label: ready ? 'Regresar a revisión' : 'Marcar listo',
        disabled: pending,
        onSelect: () => on.onReady(row, !ready),
      },
      {
        key: 'move',
        label: 'Cambiar día de entrega',
        onSelect: () => on.onMove(row),
      },
    )
  }
  if (row.stop?.status !== 'Pendiente') return items
  items.push({
    key: 'correct',
    label: 'Marcar entrega por el repartidor',
    onSelect: () => on.onCorrect(row),
  })
  if (row.stage.kind === 'assigned') {
    items.push({
      key: 'unassign',
      label: 'Quitar del repartidor',
      destructive: true,
      disabled: pending,
      onSelect: () => on.onUnassign(row),
    })
  }
  return items
}
