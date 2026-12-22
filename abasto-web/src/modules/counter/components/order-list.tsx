import { InboxIcon } from 'lucide-react'

import {
  DataTable,
  TableWrap,
  Td,
  Th,
} from '#/modules/counter/components/data-table'
import { EmptyState } from '#/modules/counter/components/empty-state'
import { OrderFulfillment } from '#/modules/counter/components/order-fulfillment'
import { OrderStepActions } from '#/modules/counter/components/order-step-actions'
import type { OrderStepActionsProps } from '#/modules/counter/components/order-step-actions'
import { StatusBadge } from '#/modules/counter/components/status-badge'
import { orderCode, orderDateLabel } from '#/modules/counter/lib/order-format'
import { openOnRowKey } from '#/modules/counter/lib/order-row-menu'
import type { CounterDeliveriesData } from '#/modules/deliveries/lib/delivery-inputs'
import type { OrderSummary } from '#/modules/orders/services/order-reads'
import { formatCents } from '#/modules/pricing/lib/money'

type OrderListProps = Omit<
  OrderStepActionsProps,
  'order' | 'delivery' | 'riders'
> & {
  orders: ReadonlyArray<OrderSummary>
  /** Open home deliveries; null while delivery is off. */
  deliveries: CounterDeliveriesData | null
  /** Server time the expiry labels are computed against. */
  now: Date
  /** Hidden when the active filter already names the status. */
  showStatus: boolean
  emptyMessage: string
}

export function OrderList({
  orders,
  deliveries,
  now,
  showStatus,
  emptyMessage,
  ...actions
}: OrderListProps) {
  if (orders.length === 0) {
    return (
      <EmptyState icon={<InboxIcon size={28} aria-hidden />}>
        {emptyMessage}
      </EmptyState>
    )
  }
  const { onOpen } = actions
  const rows = orders.map((order) => ({
    order,
    delivery: deliveries?.deliveries.find((row) => row.orderId === order.id),
  }))
  const riders = deliveries?.riders ?? []

  return (
    <div className="@container">
      <ul data-stagger className="flex flex-col gap-2.5 @3xl:hidden">
        {rows.map(({ order, delivery }) => (
          <li
            key={order.id}
            tabIndex={0}
            onClick={() => onOpen(order.id)}
            onKeyDown={openOnRowKey(() => onOpen(order.id))}
            className="grid cursor-pointer gap-3 rounded-xl border border-panel-border bg-white p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <div className="flex items-start justify-between gap-3">
              <OrderIdentity order={order} now={now} />
              <OrderTotal order={order} delivery={delivery} />
            </div>
            <OrderFulfillment
              order={order}
              delivery={delivery}
              riders={riders}
              now={now}
            />
            <div className="flex items-center justify-between gap-3">
              {showStatus && <StatusBadge status={order.status} />}
              <div className="ml-auto">
                <OrderStepActions
                  {...actions}
                  order={order}
                  delivery={delivery}
                  riders={riders}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>
      <TableWrap className="hidden rounded-xl border border-panel-border bg-white @3xl:block">
        <DataTable>
          <thead>
            <tr>
              <Th className="md:pl-5">Pedido</Th>
              <Th>Entrega</Th>
              {showStatus && <Th>Estado</Th>}
              <Th className="text-right">Total</Th>
              <Th className="md:pr-5">
                <span className="sr-only">Acciones</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ order, delivery }) => (
              <tr
                key={order.id}
                tabIndex={0}
                onClick={() => onOpen(order.id)}
                onKeyDown={openOnRowKey(() => onOpen(order.id))}
                className="cursor-pointer transition-colors outline-none hover:bg-[#fdfaf6] focus-visible:bg-[#fdfaf6] focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset"
              >
                <Td className="md:pl-5">
                  <OrderIdentity order={order} now={now} />
                </Td>
                <Td className="max-w-[420px] whitespace-normal">
                  <OrderFulfillment
                    order={order}
                    delivery={delivery}
                    riders={riders}
                    now={now}
                  />
                </Td>
                {showStatus && (
                  <Td>
                    <StatusBadge status={order.status} />
                  </Td>
                )}
                <Td className="text-right">
                  <OrderTotal order={order} delivery={delivery} />
                </Td>
                <Td className="md:pr-5">
                  <OrderStepActions
                    {...actions}
                    order={order}
                    delivery={delivery}
                    riders={riders}
                  />
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </TableWrap>
    </div>
  )
}

function OrderIdentity({ order, now }: { order: OrderSummary; now: Date }) {
  return (
    <div className="min-w-0">
      <strong className="block text-sm font-[650] text-ink-figure">
        {order.customerName}
      </strong>
      <span className="mt-0.5 flex flex-wrap gap-x-2.5 text-xs whitespace-nowrap text-ink-muted tabular-nums">
        <span>{orderCode(order.id)}</span>
        <span>{orderDateLabel(order.createdAt, now)}</span>
      </span>
    </div>
  )
}

function OrderTotal({
  order,
  delivery,
}: {
  order: OrderSummary
  delivery?: CounterDeliveriesData['deliveries'][number]
}) {
  return (
    <div className="shrink-0 text-right tabular-nums">
      <strong className="block text-[15px] font-[650] text-ink-figure">
        {formatCents(order.totalCents)}
      </strong>
      {delivery && (
        <span className="mt-0.5 block text-xs text-ink-muted">
          {delivery.cashTenderedCents
            ? `Paga con ${formatCents(delivery.cashTenderedCents)}`
            : 'Importe exacto'}
          {delivery.feeCents > 0 && (
            <span className="block">
              Incluye envío {formatCents(delivery.feeCents)}
            </span>
          )}
        </span>
      )}
    </div>
  )
}
