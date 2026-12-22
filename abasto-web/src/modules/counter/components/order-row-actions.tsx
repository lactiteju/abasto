import { useState } from 'react'

import { RowActionsMenu } from '#/components/row-actions-menu'
import type { RowMenuItem } from '#/components/row-actions-menu'
import { ReopenSaleDialog } from '#/modules/counter/components/reopen-sale-button'
import { useOrderActions } from '#/modules/counter/hooks/use-order-actions'
import { useRemissionNote } from '#/modules/counter/hooks/use-remission-note'
import { orderCode } from '#/modules/counter/lib/order-format'
import { orderRowMenuItems } from '#/modules/counter/lib/order-row-menu'
import type { OrderSummary } from '#/modules/orders/services/order-reads'

type OrderRowActionsProps = {
  order: OrderSummary
  warehouseName: string
  canReopen: boolean
  onOpen: (orderId: string) => void
  /** Actions only this order has, listed last. */
  extraItems?: ReadonlyArray<RowMenuItem>
}

/**
 * The «⋯» menu of an order row (Ver pedido, Nota PDF, Editar venta) with the
 * «Editar venta» confirmation. Events stop here so they never reach the
 * clickable row that wraps it (React bubbles through portals too).
 */
export function OrderRowActions({
  order,
  warehouseName,
  canReopen,
  onOpen,
  extraItems = [],
}: OrderRowActionsProps) {
  const note = useRemissionNote(warehouseName)
  const actions = useOrderActions()
  const [confirming, setConfirming] = useState(false)
  // Delivery sales are never reopened (the service refuses too).
  const canEdit = canReopen && order.fulfillment === 'pickup'
  const reopenable = canEdit && order.status === 'Recogido'

  const items = orderRowMenuItems({
    status: order.status,
    canReopen: canEdit,
    pdfPending: note.pending,
    reopenPending: actions.pending,
    onView: () => onOpen(order.id),
    onPdf: () => void note.download(order.id),
    onReopen: () => setConfirming(true),
  })

  return (
    <div
      className="inline-flex"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <RowActionsMenu
        label={`Acciones de ${orderCode(order.id)}`}
        items={[...items, ...extraItems]}
      />
      {reopenable && (
        <ReopenSaleDialog
          orderId={order.id}
          totalCents={order.totalCents}
          onReopened={(reopened) => onOpen(reopened.id)}
          open={confirming}
          onOpenChange={setConfirming}
          pending={actions.pending}
          reopen={actions.reopenSale}
        />
      )}
    </div>
  )
}
