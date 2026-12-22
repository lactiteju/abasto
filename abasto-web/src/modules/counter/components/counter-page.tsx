import { PlusIcon } from 'lucide-react'
import { useState } from 'react'

import { PageHeading } from '#/components/page-heading'
import type { CounterDeliveriesData } from '#/modules/deliveries/lib/delivery-inputs'
import { IncidentsPanel } from '#/modules/incidents/components/incidents-panel'
import type { IncidentRow } from '#/modules/incidents/lib/incident-inputs'
import { CashPanel } from '#/modules/cash/components/cash-panel'
import { ActionButton } from '#/modules/counter/components/action-button'
import { NewOrderDialog } from '#/modules/counter/components/new-order-dialog'
import { OrderFilters } from '#/modules/counter/components/order-filters'
import { OrderList } from '#/modules/counter/components/order-list'
import { OrderViewDialog } from '#/modules/counter/components/order-view-dialog'
import {
  defaultStatusFilter,
  filterOrders,
  statusCounts,
} from '#/modules/counter/lib/order-status'
import { searchOrders } from '#/modules/counter/lib/order-search'
import type { StatusFilter } from '#/modules/counter/lib/order-status'
import type { CounterOverview } from '#/modules/counter/types/counter-view'

type CounterPageProps = {
  overview: CounterOverview
  incidents?: ReadonlyArray<IncidentRow>
  /** Open home deliveries; null while delivery is off. */
  deliveries?: CounterDeliveriesData | null
}

const emptyMessages: Record<StatusFilter, string> = {
  'Por atender': 'Todo atendido. Las ventas y reservas nuevas aparecen aquí.',
  Recogido: 'Aún no se ha entregado ningún pedido.',
  Cancelado: 'No hay pedidos cancelados.',
  Vencido: 'No hay reservas vencidas.',
  Todos: 'Aún no hay pedidos en este almacén.',
}

export function CounterPage({
  overview,
  incidents = [],
  deliveries = null,
}: CounterPageProps) {
  const [filter, setFilter] = useState<StatusFilter>(defaultStatusFilter)
  const [composing, setComposing] = useState(false)
  const [query, setQuery] = useState('')
  const [opened, setOpened] = useState<{ id: string; paying?: boolean }>()
  const open = (id: string) => setOpened({ id })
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

  const orders = searchOrders(filterOrders(overview.orders, filter), query)
  const search = query.trim()
  const drawerOpen = overview.cash !== null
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
      <IncidentsPanel incidents={incidents} />
      <OrderFilters
        filter={filter}
        counts={counts}
        onFilter={setFilter}
        query={query}
        onQuery={setQuery}
      />
      <OrderList
        orders={orders}
        deliveries={deliveries}
        now={overview.now}
        warehouseName={selected.name}
        canReopen={overview.canReopenSales}
        drawerOpen={drawerOpen}
        showStatus={filter === 'Todos'}
        emptyMessage={
          search
            ? `Ningún pedido de «${filter}» coincide con «${search}».`
            : emptyMessages[filter]
        }
        onOpen={open}
        onCharge={(id) => setOpened({ id, paying: true })}
      />
      {composing && (
        <NewOrderDialog
          key={selected.id}
          warehouseId={selected.id}
          warehouseName={selected.name}
          customers={overview.customers}
          sellable={overview.sellable}
          reservationHours={overview.reservationHours}
          drawerOpen={drawerOpen}
          onClose={() => setComposing(false)}
          onCreated={open}
          canEditListPrices={overview.canEditListPrices}
          canEditCustomerPrices={overview.canEditCustomerPrices}
        />
      )}
      {opened && (
        <OrderViewDialog
          key={opened.id}
          orderId={opened.id}
          startPaying={opened.paying}
          sellable={overview.sellable}
          now={overview.now}
          warehouseName={selected.name}
          drawerOpen={drawerOpen}
          canReopen={overview.canReopenSales}
          onClose={() => setOpened(undefined)}
        />
      )}
    </>
  )
}
