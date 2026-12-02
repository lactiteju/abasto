import { PlusIcon, StarIcon } from 'lucide-react'
import { useActionRunner } from '#/hooks/use-action-runner'
import { setPreferredWarehouseFn } from '#/modules/warehouses/server/warehouses'
import { useState } from 'react'

import { PageHeading } from '#/components/page-heading'
import { CashPanel } from '#/modules/cash/components/cash-panel'
import { ActionButton } from '#/modules/counter/components/action-button'
import { FieldSelect } from '#/modules/counter/components/form-controls'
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
import { cn } from '#/lib/utils/cn'
import { hasWarehouseChoice } from '#/modules/warehouses/lib/warehouse-choice'

type CounterPageProps = {
  overview: CounterOverview
  onSelectWarehouse: (warehouseId: string) => void
}

export function CounterPage({ overview, onSelectWarehouse }: CounterPageProps) {
  const [filter, setFilter] = useState<StatusFilter>(defaultStatusFilter)
  const [composing, setComposing] = useState(false)
  const [openId, setOpenId] = useState<string>()
  const selected = overview.warehouses.find(
    ({ id }) => id === overview.selectedId,
  )

  const run = useActionRunner()
  const isPreferred = selected?.id === overview.preferredId
  const togglePreferred = () =>
    selected &&
    void run(
      () =>
        setPreferredWarehouseFn({
          data: { warehouseId: isPreferred ? null : selected.id },
        }),
      {
        success: isPreferred
          ? 'Ya no tienes almacén predeterminado.'
          : `${selected.name} se abrirá por defecto.`,
      },
    )

  const warehousePicker =
    selected &&
    (hasWarehouseChoice(overview.warehouses) ? (
      <div className="flex items-center gap-1.5">
        <label className="flex min-w-[200px] items-center gap-2 text-[13px] font-medium text-[#513f45]">
          <span className="shrink-0">Almacén</span>
          <FieldSelect
            value={selected.id}
            onChange={(event) => {
              setFilter(defaultStatusFilter)
              onSelectWarehouse(event.target.value)
            }}
          >
            {overview.warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name}
                {warehouse.id === overview.preferredId ? ' ★' : ''}
              </option>
            ))}
          </FieldSelect>
        </label>
        <button
          type="button"
          disabled={run.pending}
          aria-pressed={isPreferred}
          aria-label={
            isPreferred
              ? `Quitar ${selected.name} como predeterminado`
              : `Abrir siempre en ${selected.name}`
          }
          title={
            isPreferred
              ? 'Almacén predeterminado (clic para quitar)'
              : 'Fijar como predeterminado'
          }
          onClick={togglePreferred}
          className={cn(
            'grid size-10 place-items-center rounded-[9px] text-[#9c898f] transition-colors hover:bg-[#f3ede8] hover:text-[#3b2251] disabled:opacity-45',
            isPreferred && 'text-[#d08a12] hover:text-[#b37306]',
          )}
        >
          <StarIcon
            size={19}
            aria-hidden
            fill={isPreferred ? 'currentColor' : 'none'}
          />
        </button>
      </div>
    ) : (
      <p className="text-[13px] font-medium text-[#513f45]">
        Almacén{' '}
        <span className="font-[650] text-[#442460]">{selected.name}</span>
      </p>
    ))

  const heading = (
    <PageHeading
      title="Ventas"
      description="Vende o reserva producto a tus clientes y entrega sus pedidos."
      actions={
        selected && (
          <div className="flex flex-wrap items-center gap-3">
            {warehousePicker}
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
