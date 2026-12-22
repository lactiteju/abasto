import { useMemo, useState } from 'react'
import { ClipboardCheckIcon, TruckIcon } from 'lucide-react'

import { FilterTabs } from '#/components/filter-tabs'
import { SearchBox } from '#/components/search-box'
import { AssignRiderDialog } from '#/modules/deliveries/components/assign-rider-dialog'
import { CorrectStopDialog } from '#/modules/deliveries/components/correct-stop-dialog'
import { DeliveryOrderList } from '#/modules/deliveries/components/delivery-order-list'
import { DeliveryProductsDialog } from '#/modules/deliveries/components/delivery-products-dialog'
import { MoveDayDialog } from '#/modules/deliveries/components/move-day-dialog'
import { OrderSelectionBar } from '#/modules/deliveries/components/order-selection-bar'
import { UnsettledDeliveries } from '#/modules/deliveries/components/unsettled-deliveries'
import {
  useDeliveryOrderActions,
  useDeliveryOrders,
} from '#/modules/deliveries/hooks/use-delivery-orders'
import {
  countByFilter,
  filterOrders,
  nextToReview,
  openingFilter,
  orderFilters,
} from '#/modules/deliveries/lib/order-list-view'
import type { OrderFilter } from '#/modules/deliveries/lib/order-list-view'
import { isEditable } from '#/modules/deliveries/lib/order-stage'
import type { DeliveryOrderRow } from '#/modules/deliveries/services/delivery-orders'
import type { EntregasOverview } from '#/modules/deliveries/services/entregas-overview'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { EmptyPanel } from '#/modules/inventory/components/empty-panel'

type Props = {
  warehouseId: string
  date: string
  /** Business day of the server. */
  today: string
  riders: EntregasOverview['riders']
  onOuting: (runId: string) => void
  onDateChange: (date: string) => void
}

type Open =
  | { kind: 'products' | 'correct'; orderId: string }
  | { kind: 'assign' | 'move'; orderIds: ReadonlyArray<string> }

const idsOf = (rows: ReadonlyArray<DeliveryOrderRow>) =>
  rows.map(({ orderId }) => orderId)

const emptyText: Record<OrderFilter, string> = {
  waiting: 'No queda ningún pedido por salir este día.',
  out: 'Ningún repartidor lleva pedidos de este día.',
  done: 'Todavía no se termina ninguna entrega de este día.',
  all: 'No hay pedidos.',
}

/** Pedidos tab: review the day's delivery orders, mark them ready and hand them to riders. */
export function DeliveryOrdersTab({
  warehouseId,
  date,
  today,
  riders,
  onOuting,
  onDateChange,
}: Props) {
  const query = useDeliveryOrders(warehouseId, date)
  const actions = useDeliveryOrderActions(warehouseId, date)
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [chosenFilter, setChosenFilter] = useState<OrderFilter>()
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<Open>()
  const rows = useMemo(() => query.data ?? [], [query.data])

  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-ink-muted">
        Cargando pedidos…
      </p>
    )
  }
  if (query.isError) {
    return (
      <div role="alert" className="grid justify-items-start gap-3 text-sm">
        <p className="text-[#a3173f]">No pudimos cargar los pedidos.</p>
        <ActionButton onClick={() => void query.refetch()}>
          Intentar de nuevo
        </ActionButton>
      </div>
    )
  }

  const counts = countByFilter(rows)
  const filter = chosenFilter ?? openingFilter(counts)
  const shown = filterOrders(rows, filter, search)
  const waiting = rows.filter(({ stage }) => isEditable(stage))
  const toReview = waiting.filter(({ stage }) => stage.kind === 'review')
  const ready = waiting.filter(({ stage }) => stage.kind === 'ready')
  const chosen = shown.filter(
    (row) => isEditable(row.stage) && picked.has(row.orderId),
  )
  const rowOf = (id: string) => rows.find((row) => row.orderId === id)
  const rowsOf = (ids: ReadonlyArray<string>) =>
    waiting.filter(({ orderId }) => ids.includes(orderId))
  const close = () => setOpen(undefined)
  const finish = () => {
    close()
    setPicked(new Set())
  }
  const pick = (ids: ReadonlyArray<string>, on: boolean) => {
    const next = new Set(picked)
    for (const id of ids) {
      if (on) next.add(id)
      else next.delete(id)
    }
    setPicked(next)
  }
  const openRow = open && 'orderId' in open ? rowOf(open.orderId) : undefined
  const openRows = open && 'orderIds' in open ? rowsOf(open.orderIds) : []
  const late = date < today && waiting.length > 0

  return (
    <div>
      <UnsettledDeliveries warehouseId={warehouseId} className="mb-4" />
      {late && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[10px] bg-[#fbeae7] p-3 pl-4 text-sm text-[#8f2f27]">
          <p className="min-w-0 flex-1 basis-60">
            {waiting.length === 1
              ? '1 pedido se quedó sin salir este día.'
              : `${waiting.length} pedidos se quedaron sin salir este día.`}
          </p>
          <ActionButton
            disabled={actions.pending}
            onClick={async () => {
              const moved = await actions.moveToDay(idsOf(waiting), today)
              if (moved) onDateChange(today)
            }}
          >
            Pasar a hoy
          </ActionButton>
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyPanel
          title="Sin pedidos para este día"
          description="Llegan solos cuando los clientes piden a domicilio desde la tienda o la app."
        />
      ) : (
        <>
          {waiting.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2.5">
              {toReview.length > 0 && (
                <ActionButton
                  tone="primary"
                  onClick={() =>
                    setOpen({ kind: 'products', orderId: toReview[0].orderId })
                  }
                >
                  <ClipboardCheckIcon size={18} aria-hidden />
                  {toReview.length === 1
                    ? 'Revisar 1 pedido'
                    : `Revisar ${toReview.length} pedidos`}
                </ActionButton>
              )}
              {ready.length > 0 && (
                <ActionButton
                  tone={toReview.length ? 'secondary' : 'primary'}
                  onClick={() =>
                    setOpen({ kind: 'assign', orderIds: idsOf(ready) })
                  }
                >
                  <TruckIcon size={18} aria-hidden />
                  {ready.length === 1
                    ? 'Asignar 1 listo'
                    : `Asignar ${ready.length} listos`}
                </ActionButton>
              )}
            </div>
          )}
          <div className="mb-4 flex flex-col gap-3 tablet:flex-row tablet:items-end tablet:justify-between tablet:gap-6">
            <FilterTabs
              label="Filtrar pedidos"
              options={orderFilters.map((option) => ({
                ...option,
                count: counts[option.value],
              }))}
              value={filter}
              onChange={setChosenFilter}
            />
            <div className="flex tablet:w-72">
              <SearchBox
                value={search}
                onChange={setSearch}
                label="Buscar pedido"
                placeholder="Cliente, código o dirección"
              />
            </div>
          </div>
          {shown.length ? (
            <DeliveryOrderList
              rows={shown}
              picked={picked}
              onPick={pick}
              pending={actions.pending}
              onProducts={({ orderId }) =>
                setOpen({ kind: 'products', orderId })
              }
              onAssign={({ orderId }) =>
                setOpen({ kind: 'assign', orderIds: [orderId] })
              }
              onReady={({ orderId }, next) =>
                void actions.setReady(orderId, next)
              }
              onMove={({ orderId }) =>
                setOpen({ kind: 'move', orderIds: [orderId] })
              }
              onCorrect={({ orderId }) => setOpen({ kind: 'correct', orderId })}
              onUnassign={({ orderId }) => void actions.unassign(orderId)}
              onOuting={onOuting}
            />
          ) : (
            <p className="rounded-xl border border-dashed border-[#e6dfeb] bg-white p-6 text-sm text-ink-muted">
              {search
                ? `Ningún pedido coincide con «${search}».`
                : emptyText[filter]}
            </p>
          )}
          <OrderSelectionBar
            orders={chosen}
            pending={actions.pending}
            onReady={() => {
              const review = chosen.filter(
                ({ stage }) => stage.kind === 'review',
              )
              void actions.setManyReady(idsOf(review))
            }}
            onAssign={() =>
              setOpen({ kind: 'assign', orderIds: idsOf(chosen) })
            }
            onMove={() => setOpen({ kind: 'move', orderIds: idsOf(chosen) })}
            onClear={() => setPicked(new Set())}
          />
        </>
      )}
      {open?.kind === 'products' && openRow && (
        <DeliveryProductsDialog
          key={openRow.orderId}
          row={openRow}
          warehouseId={warehouseId}
          date={date}
          editable={isEditable(openRow.stage)}
          left={toReview.filter((row) => row !== openRow).length}
          onReviewed={() => {
            const next = nextToReview(rows, openRow.orderId)
            setOpen(next && { kind: 'products', orderId: next.orderId })
          }}
          onClose={close}
        />
      )}
      {open?.kind === 'correct' && openRow && (
        <CorrectStopDialog
          row={openRow}
          warehouseId={warehouseId}
          date={date}
          onClose={close}
        />
      )}
      {open?.kind === 'assign' && openRows.length > 0 && (
        <AssignRiderDialog
          warehouseId={warehouseId}
          date={date}
          orders={openRows}
          riders={riders}
          onAssigned={finish}
          onClose={close}
        />
      )}
      {open?.kind === 'move' && openRows.length > 0 && (
        <MoveDayDialog
          warehouseId={warehouseId}
          date={date}
          today={today}
          orders={openRows}
          onMoved={finish}
          onClose={close}
        />
      )}
    </div>
  )
}
