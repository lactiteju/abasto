import {
  CellNote,
  DataTable,
  TableWrap,
  Td,
  Th,
} from '#/modules/counter/components/data-table'
import { InboxIcon } from 'lucide-react'
import { EmptyState } from '#/modules/counter/components/empty-state'
import { OrderRowActions } from '#/modules/counter/components/order-row-actions'
import { StatusBadge } from '#/modules/counter/components/status-badge'
import {
  expiryLabel,
  orderCode,
  orderDateLabel,
} from '#/modules/counter/lib/order-format'
import { openOnRowKey } from '#/modules/counter/lib/order-row-menu'
import { formatCents } from '#/modules/pricing/lib/money'
import type { OrderSummary } from '#/modules/orders/services/order-reads'

type OrderListProps = {
  orders: ReadonlyArray<OrderSummary>
  /** Server time the expiry labels are computed against. */
  now: Date
  warehouseName: string
  /** Owner only: «Editar venta» in the menu of delivered rows. */
  canReopen: boolean
  onOpen: (orderId: string) => void
}

export function OrderList({
  orders,
  now,
  warehouseName,
  canReopen,
  onOpen,
}: OrderListProps) {
  if (orders.length === 0) {
    return (
      <EmptyState icon={<InboxIcon size={28} aria-hidden />}>
        No hay pedidos aquí. Las ventas y reservas nuevas aparecen en esta
        lista.
      </EmptyState>
    )
  }
  return (
    <>
      <ul data-stagger className="flex flex-col gap-2.5 md:hidden">
        {orders.map((order) => (
          <li
            key={order.id}
            tabIndex={0}
            onClick={() => onOpen(order.id)}
            onKeyDown={openOnRowKey(() => onOpen(order.id))}
            className="cursor-pointer rounded-xl border border-[#f0eae3] bg-white p-3.5 outline-none focus-visible:ring-2 focus-visible:ring-[#3b2251]/40"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <strong className="block text-sm">{orderCode(order.id)}</strong>
                <span className="block truncate text-[13px] text-[#785e67]">
                  {order.customerName}
                </span>
                <span className="block text-xs text-[#785e67]">
                  {orderDateLabel(order.createdAt, now)}
                </span>
              </div>
              <StatusBadge status={order.status} />
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <div>
                <strong className="text-base tabular-nums">
                  {formatCents(order.totalCents)}
                </strong>
                {order.status === 'Reservado' && (
                  <CellNote>{expiryLabel(order.expiresAt, now)}</CellNote>
                )}
              </div>
              <OrderRowActions
                order={order}
                warehouseName={warehouseName}
                canReopen={canReopen}
                onOpen={onOpen}
              />
            </div>
          </li>
        ))}
      </ul>
      <TableWrap className="rounded-xl border border-[#f0eae3] bg-white max-md:hidden">
        <DataTable>
          <thead>
            <tr>
              <Th>Pedido</Th>
              <Th>Fecha</Th>
              <Th>Cliente</Th>
              <Th>Estado</Th>
              <Th className="text-right">Total</Th>
              <Th>
                <span className="sr-only">Acciones</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr
                key={order.id}
                tabIndex={0}
                onClick={() => onOpen(order.id)}
                onKeyDown={openOnRowKey(() => onOpen(order.id))}
                className="cursor-pointer outline-none hover:bg-[#fefdfb] focus-visible:bg-[#fefdfb] focus-visible:ring-2 focus-visible:ring-[#3b2251]/40 focus-visible:ring-inset"
              >
                <Td>
                  <strong>{orderCode(order.id)}</strong>
                  <CellNote>
                    {order.status === 'Reservado'
                      ? expiryLabel(order.expiresAt, now)
                      : ''}
                  </CellNote>
                </Td>
                <Td className="whitespace-nowrap">
                  {orderDateLabel(order.createdAt, now)}
                </Td>
                <Td>{order.customerName}</Td>
                <Td>
                  <StatusBadge status={order.status} />
                </Td>
                <Td className="text-right tabular-nums">
                  {formatCents(order.totalCents)}
                </Td>
                <Td className="text-right">
                  <OrderRowActions
                    order={order}
                    warehouseName={warehouseName}
                    canReopen={canReopen}
                    onOpen={onOpen}
                  />
                </Td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </TableWrap>
    </>
  )
}
