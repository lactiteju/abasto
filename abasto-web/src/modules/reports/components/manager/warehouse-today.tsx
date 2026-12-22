import { Link } from '@tanstack/react-router'

import type { SupplierOrderSummary } from '#/modules/inventory/services/supplier-order-reads'
import { formatCents } from '#/modules/pricing/lib/money'
import { Figure, Panel } from '#/modules/reports/components/owner/owner-panel'
import { timeLabel } from '#/modules/reports/lib/manager-format'
import { shortDay } from '#/modules/reports/lib/owner-series'
import type { ManagerDashboard } from '#/modules/reports/types/manager-dashboard'

const card = 'px-[18px] py-4'
const link =
  'mt-2 inline-block text-[13px] font-[650] text-ink-link hover:underline'

/** The manager's drawer right now. */
export function OpenCash({ rows }: { rows: ManagerDashboard['cash']['rows'] }) {
  const open = rows.find((row) => row.status === 'open')
  return (
    <Panel className={card}>
      {open ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] text-muted-foreground">
              Caja, esperado ahora
            </span>
            <span className="rounded-full bg-status-green-bg px-[9px] py-0.5 text-xs font-[650] text-[#1d7a4b]">
              Abierta {timeLabel(open.openedAt)}
            </span>
          </div>
          <Figure
            label=""
            size="lg"
            value={formatCents(open.expectedCents)}
            note="Lo que debe haber al contar en este momento."
          />
        </>
      ) : (
        <Figure
          label="Caja"
          size="lg"
          tone="quiet"
          value="Cerrada"
          note="No hay un turno de caja abierto."
        />
      )}
      <Link to="/mostrador" className={link}>
        Ir a la caja
      </Link>
    </Panel>
  )
}

/** Supplier orders still to arrive. */
export function PendingOrders({
  orders,
  warehouseId,
}: {
  orders: Array<SupplierOrderSummary>
  warehouseId: string
}) {
  return (
    <Panel className={card}>
      <h3 className="mb-1 text-[15px] font-[650] text-ink-figure">
        Pedidos por recibir
      </h3>
      {orders.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">
          No hay pedidos pendientes con proveedores.
        </p>
      ) : (
        <ul className="grid gap-[5px] text-[13px] text-ink-row">
          {orders.map((order) => (
            <li key={order.id} className="flex justify-between gap-2">
              <span className="min-w-0">
                {order.supplierName} ·{' '}
                {order.expectedOn
                  ? `llega el ${shortDay(order.expectedOn)}`
                  : `pedido del ${shortDay(order.purchasedOn)}`}
              </span>
              <span className="tabular-nums">
                {formatCents(order.totalCostCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Link to="/inventario" search={{ almacen: warehouseId }} className={link}>
        Ver pedidos a proveedor
      </Link>
    </Panel>
  )
}
