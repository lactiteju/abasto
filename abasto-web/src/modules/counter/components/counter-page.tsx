import { PlusIcon } from 'lucide-react'
import { useState } from 'react'

import { cn } from '#/lib/utils/cn'
import { PageHeading } from '#/components/page-heading'
import { DeliveriesPanel } from '#/modules/deliveries/components/deliveries-panel'
import type { CounterDeliveriesData } from '#/modules/deliveries/lib/delivery-inputs'
import { IncidentsPanel } from '#/modules/incidents/components/incidents-panel'
import type { IncidentRow } from '#/modules/incidents/lib/incident-inputs'
import { CashPanel } from '#/modules/cash/components/cash-panel'
import { ActionButton } from '#/modules/counter/components/action-button'
import { NewOrderDialog } from '#/modules/counter/components/new-order-dialog'
import { OrderList } from '#/modules/counter/components/order-list'
import { OrderViewDialog } from '#/modules/counter/components/order-view-dialog'
import {
  defaultStatusFilter,
  filterOrders,
  orderStatusFilters,
  statusCounts,
} from '#/modules/counter/lib/order-status'
import type { StatusFilter } from '#/modules/counter/lib/order-status'
import type { CounterOverview } from '#/modules/counter/types/counter-view'

type CounterPageProps = {
  overview: CounterOverview
  incidents?: ReadonlyArray<IncidentRow>
  /** Open home deliveries; null while delivery is off. */
  deliveries?: CounterDeliveriesData | null
}

export function CounterPage({
  overview,
  incidents = [],
  deliveries = null,
}: CounterPageProps) {
  const [filter, setFilter] = useState<StatusFilter>(defaultStatusFilter)
  const [composing, setComposing] = useState(false)
  const [openId, setOpenId] = useState<string>()
  const selected = overview.warehouses.find(
    ({ id }) => id === overview.selectedId,
  )

  const heading = (
    <PageHeading
      title="Ventas"
      description="Vende o reserva producto a tus clientes y entrega sus pedidos."
      actions={
        selected && (
          <div className="flex flex-wrap items-center gap-3">
            <ActionButton tone="primary" onClick={() => setComposing(true)}>
              <PlusIcon size={19} />
              Nueva venta
            </ActionButton>
          </div>
        )
      }
    />
  )
  if (!selected) {
    return (
      <>
        {heading}
        <p className="text-sm text-ink-muted">
          Aún no tienes almacenes asignados.
        </p>
      </>
    )
  }

  const orders = filterOrders(overview.orders, filter)
  const counts = statusCounts(overview.orders)

  return (
    <>
      {heading}
      <CashPanel
        warehouseId={selected.id}
        warehouseName={selected.name}
        cash={overview.cash}
        canViewHistory={overview.canViewCashHistory}
      />
      {deliveries && <DeliveriesPanel data={deliveries} />}
      <IncidentsPanel incidents={incidents} />
      <div
        role="group"
        aria-label="Filtrar por estado"
        className="mb-4 flex flex-wrap gap-1 border-b border-[#ece4df]"
      >
        {orderStatusFilters.map((status) => {
          const active = filter === status
          return (
            <button
              key={status}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(status)}
              className={cn(
                '-mb-px inline-flex min-h-[40px] items-center gap-2 border-b-2 border-transparent px-3 text-sm text-[#7d656d] transition-colors hover:text-[#3b2251] focus-visible:outline-2 focus-visible:outline-primary',
                active && 'border-primary font-[650] text-[#3b2251]',
              )}
            >
              {status}
              <span
                className={cn(
                  'min-w-[22px] rounded-full bg-[#f3ede8] px-1.5 py-0.5 text-center text-xs tabular-nums',
                  active && 'bg-primary text-brand-ink',
                )}
              >
                {counts[status]}
              </span>
            </button>
          )
        })}
      </div>
      <OrderList
        orders={orders}
        now={overview.now}
        warehouseName={selected.name}
        canReopen={overview.canReopenSales}
        onOpen={setOpenId}
      />
      {composing && (
        <NewOrderDialog
          key={selected.id}
          warehouseId={selected.id}
          warehouseName={selected.name}
          customers={overview.customers}
          sellable={overview.sellable}
          reservationHours={overview.reservationHours}
          drawerOpen={overview.cash !== null}
          onClose={() => setComposing(false)}
          onCreated={setOpenId}
          canEditListPrices={overview.canEditListPrices}
          canEditCustomerPrices={overview.canEditCustomerPrices}
        />
      )}
      {openId && (
        <OrderViewDialog
          key={openId}
          orderId={openId}
          sellable={overview.sellable}
          now={overview.now}
          warehouseName={selected.name}
          drawerOpen={overview.cash !== null}
          canReopen={overview.canReopenSales}
          onClose={() => setOpenId(undefined)}
        />
      )}
    </>
  )
}
