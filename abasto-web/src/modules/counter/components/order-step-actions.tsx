import { useNavigate } from '@tanstack/react-router'
import { ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'

import type { RowMenuItem } from '#/components/row-actions-menu'
import { ActionButton } from '#/modules/counter/components/action-button'
import { OrderConfirmDialog } from '#/modules/counter/components/order-confirm-dialog'
import { OrderRowActions } from '#/modules/counter/components/order-row-actions'
import { orderCode } from '#/modules/counter/lib/order-format'
import { orderNextStep } from '#/modules/counter/lib/order-next-step'
import { drawerClosedNotice } from '#/modules/counter/lib/order-status'
import { RiderMenu } from '#/modules/deliveries/components/rider-menu'
import { useDeliveryActions } from '#/modules/deliveries/hooks/use-deliveries'
import type {
  CounterDeliveriesData,
  DeliveryRow,
} from '#/modules/deliveries/lib/delivery-inputs'
import type { OrderSummary } from '#/modules/orders/services/order-reads'
import { formatCents } from '#/modules/pricing/lib/money'

export type OrderStepActionsProps = {
  order: OrderSummary
  delivery?: DeliveryRow
  riders: CounterDeliveriesData['riders']
  warehouseName: string
  canReopen: boolean
  drawerOpen: boolean
  onOpen: (orderId: string) => void
  /** Opens the order on its payment step. */
  onCharge: (orderId: string) => void
}

const stepButton =
  'min-h-10 border-transparent bg-secondary px-3.5 py-2 text-[13px] text-secondary-foreground hover:bg-[#e6daf0] hover:text-secondary-foreground aria-expanded:bg-[#e6daf0] aria-expanded:text-secondary-foreground max-md:min-h-11'

/** The next step of an open order as one button, plus its «⋯» menu. */
export function OrderStepActions({
  order,
  delivery,
  riders,
  warehouseName,
  canReopen,
  drawerOpen,
  onOpen,
  onCharge,
}: OrderStepActionsProps) {
  const actions = useDeliveryActions()
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState<'deliver' | 'cancel'>()
  const step = orderNextStep(order, delivery)
  const code = orderCode(order.id)
  const needsDrawer = (step === 'charge' || step === 'deliver') && !drawerOpen
  const changeCents = delivery?.cashTenderedCents
    ? delivery.cashTenderedCents - order.totalCents
    : 0
  const assign = (riderId: string) => void actions.assign(order.id, riderId)

  const extraItems: Array<RowMenuItem> = delivery
    ? [
        {
          key: 'rutas',
          label: 'Ver en Rutas › Pedidos',
          onSelect: () =>
            void navigate({
              to: '/rutas',
              search: {
                almacen: order.warehouseId,
                vista: 'pedidos',
                fecha: delivery.deliveryDate,
              },
            }),
        },
        {
          key: 'cancel',
          label: 'Cancelar pedido',
          destructive: true,
          disabled: actions.pending,
          onSelect: () => setConfirming('cancel'),
        },
      ]
    : []

  return (
    <div
      className="grid justify-items-end gap-1.5"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="flex items-center gap-2">
        {step === 'charge' && (
          <ActionButton
            className={stepButton}
            disabled={needsDrawer}
            aria-label={`Cobrar y entregar ${code}`}
            onClick={() => onCharge(order.id)}
          >
            Cobrar y entregar
          </ActionButton>
        )}
        {delivery && step === 'assign' && (
          <RiderMenu
            riders={riders}
            riderId={null}
            onAssign={assign}
            trigger={
              <ActionButton
                className={stepButton}
                disabled={actions.pending}
                aria-label={`Asignar repartidor a ${code}`}
              >
                Asignar repartidor
                <ChevronDownIcon size={15} aria-hidden />
              </ActionButton>
            }
          />
        )}
        {step === 'dispatch' && (
          <ActionButton
            className={stepButton}
            disabled={actions.pending}
            aria-label={`Marcar en camino ${code}`}
            onClick={() => void actions.onTheWay(order.id)}
          >
            Marcar en camino
          </ActionButton>
        )}
        {step === 'deliver' && (
          <ActionButton
            className={stepButton}
            disabled={actions.pending || needsDrawer}
            aria-label={`Entregado y cobrado ${code}`}
            onClick={() => setConfirming('deliver')}
          >
            Entregado y cobrado
          </ActionButton>
        )}
        <OrderRowActions
          order={order}
          warehouseName={warehouseName}
          canReopen={canReopen}
          onOpen={onOpen}
          extraItems={extraItems}
        />
      </div>
      {needsDrawer && (
        <p className="text-right text-xs text-ink-muted">
          {drawerClosedNotice}
        </p>
      )}
      {confirming === 'deliver' && (
        <OrderConfirmDialog
          title={`¿Entregaste ${code}?`}
          confirmLabel="Sí, entregado y cobrado"
          pending={actions.pending}
          onConfirm={() => actions.delivered(order.id)}
          onClose={() => setConfirming(undefined)}
        >
          Entran {formatCents(order.totalCents)} a la caja y el producto sale
          del inventario.
          {changeCents > 0 &&
            ` El cliente pagó con ${formatCents(order.totalCents + changeCents)}: su cambio es ${formatCents(changeCents)}.`}
        </OrderConfirmDialog>
      )}
      {confirming === 'cancel' && (
        <OrderConfirmDialog
          destructive
          title={`¿Cancelar ${code}?`}
          confirmLabel="Sí, cancelar pedido"
          pending={actions.pending}
          onConfirm={() => actions.cancel(order.id)}
          onClose={() => setConfirming(undefined)}
        >
          El pedido de {order.customerName} se cancela y se libera el producto
          apartado.
        </OrderConfirmDialog>
      )}
    </div>
  )
}
