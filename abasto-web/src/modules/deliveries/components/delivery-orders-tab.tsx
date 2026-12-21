import { useMemo, useState } from 'react'
import { PackageIcon, TruckIcon, WalletIcon } from 'lucide-react'

import { CellNote, DataTable, TableWrap, Td, Th } from '#/components/data-table'
import { RowActionsMenu } from '#/components/row-actions-menu'
import { StatusBadge } from '#/components/status-badge'
import { AssignRiderDialog } from '#/modules/deliveries/components/assign-rider-dialog'
import { CorrectStopDialog } from '#/modules/deliveries/components/correct-stop-dialog'
import { DeliveryProductsDialog } from '#/modules/deliveries/components/delivery-products-dialog'
import {
  useDeliveryOrderActions,
  useDeliveryOrders,
  useUnsettled,
} from '#/modules/deliveries/hooks/use-delivery-orders'
import { isAssignable, isEditable } from '#/modules/deliveries/lib/order-stage'
import type { DeliveryOrderRow } from '#/modules/deliveries/services/delivery-orders'
import type { EntregasOverview } from '#/modules/deliveries/services/entregas-overview'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { formatCents } from '#/modules/pricing/lib/money'

type Props = {
  warehouseId: string
  date: string
  riders: EntregasOverview['riders']
}

type Open =
  | { kind: 'products'; orderId: string }
  | { kind: 'correct'; orderId: string }
  | { kind: 'assign' }

/** Pedidos tab: the day's delivery orders, review, ready flag and hand-off to riders. */
export function DeliveryOrdersTab({ warehouseId, date, riders }: Props) {
  const query = useDeliveryOrders(warehouseId, date)
  const unsettled = useUnsettled(warehouseId)
  const actions = useDeliveryOrderActions(warehouseId, date)
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [open, setOpen] = useState<Open>()
  const rows = useMemo(() => query.data ?? [], [query.data])
  const selectable = useMemo(
    () => rows.filter((row) => isAssignable(row.stage)),
    [rows],
  )
  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-ink-muted">
        Cargando pedidos…
      </p>
    )
  }
  if (query.isError) {
    return (
      <p role="alert" className="text-sm text-[#a3173f]">
        No pudimos cargar los pedidos. Intenta de nuevo.
      </p>
    )
  }
  const chosen = selectable.filter((row) => picked.has(row.orderId))
  const rowOf = (id: string) => rows.find((row) => row.orderId === id)
  const toggle = (id: string) => {
    const next = new Set(picked)
    if (!next.delete(id)) next.add(id)
    setPicked(next)
  }
  const dialogRow = open && open.kind !== 'assign' ? rowOf(open.orderId) : null
  const freeRiders = riders.filter((rider) => !rider.onRoute)

  return (
    <div className="grid gap-4">
      {unsettled.data?.map((rider) => (
        <div
          key={rider.riderId}
          className="flex flex-wrap items-center gap-3 rounded-[10px] bg-[#fff0d1] p-3 text-sm text-[#7d5a14]"
        >
          <WalletIcon size={18} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            {rider.riderName} entregó {rider.stops}{' '}
            {rider.stops === 1 ? 'pedido' : 'pedidos'} (
            {formatCents(rider.totalCents)}); reportó{' '}
            {formatCents(rider.reportedCents)}. Falta cobrarlos en caja.
          </span>
          <ActionButton
            disabled={actions.pending}
            onClick={() => void actions.settleRider(rider.riderId)}
          >
            Liquidar entregas
          </ActionButton>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <ActionButton
          tone="primary"
          disabled={!chosen.length}
          onClick={() => setOpen({ kind: 'assign' })}
        >
          <TruckIcon size={18} />
          Asignar a repartidor{chosen.length ? ` (${chosen.length})` : ''}
        </ActionButton>
        <span className="text-xs text-ink-muted">
          Marca como listos los pedidos que ya revisaste para poder asignarlos.
        </span>
      </div>
      {rows.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[#e6dfeb] bg-white p-5 text-sm text-ink-muted">
          <PackageIcon size={20} aria-hidden="true" className="mb-2" />
          No hay pedidos a domicilio para este día. Llegan cuando los clientes
          piden desde la tienda o la app.
        </div>
      ) : (
        <TableWrap className="rounded-xl border border-[#f1ebe5]">
          <DataTable>
            <thead>
              <tr>
                <Th>
                  <span className="sr-only">Elegir</span>
                </Th>
                <Th>Cliente</Th>
                <Th>Dirección</Th>
                <Th>Productos</Th>
                <Th>Total</Th>
                <Th>Estado</Th>
                <Th>
                  <span className="sr-only">Acciones</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <OrderRow
                  key={row.orderId}
                  row={row}
                  checked={picked.has(row.orderId)}
                  onToggle={() => toggle(row.orderId)}
                  onProducts={() =>
                    setOpen({ kind: 'products', orderId: row.orderId })
                  }
                  onCorrect={() =>
                    setOpen({ kind: 'correct', orderId: row.orderId })
                  }
                  onUnassign={() => void actions.unassign(row.orderId)}
                  pending={actions.pending}
                />
              ))}
            </tbody>
          </DataTable>
        </TableWrap>
      )}
      {open?.kind === 'products' && dialogRow && (
        <DeliveryProductsDialog
          key={dialogRow.orderId}
          row={dialogRow}
          warehouseId={warehouseId}
          date={date}
          editable={isEditable(dialogRow.stage)}
          onClose={() => setOpen(undefined)}
        />
      )}
      {open?.kind === 'correct' && dialogRow && (
        <CorrectStopDialog
          row={dialogRow}
          warehouseId={warehouseId}
          date={date}
          onClose={() => setOpen(undefined)}
        />
      )}
      {open?.kind === 'assign' && (
        <AssignRiderDialog
          warehouseId={warehouseId}
          date={date}
          orders={chosen}
          riders={freeRiders}
          onClose={() => {
            setOpen(undefined)
            setPicked(new Set())
          }}
        />
      )}
    </div>
  )
}

function OrderRow({
  row,
  checked,
  onToggle,
  onProducts,
  onCorrect,
  onUnassign,
  pending,
}: {
  row: DeliveryOrderRow
  checked: boolean
  onToggle: () => void
  onProducts: () => void
  onCorrect: () => void
  onUnassign: () => void
  pending: boolean
}) {
  const kind = row.stage.kind
  const items = [
    ...(row.stop?.status === 'Pendiente'
      ? [{ key: 'correct', label: 'Corregir…', onSelect: onCorrect }]
      : []),
    ...(kind === 'assigned'
      ? [
          {
            key: 'unassign',
            label: 'Quitar del repartidor',
            disabled: pending,
            onSelect: onUnassign,
          },
        ]
      : []),
  ]
  return (
    <tr>
      <Td>
        <input
          type="checkbox"
          className="size-4 accent-[#5b2a86]"
          aria-label={`Elegir pedido de ${row.customerName}`}
          disabled={!isAssignable(row.stage)}
          checked={checked}
          onChange={onToggle}
        />
      </Td>
      <Td>
        <strong className="font-semibold">{row.customerName}</strong>
        <CellNote>{row.phone}</CellNote>
      </Td>
      <Td className="whitespace-normal">{row.address}</Td>
      <Td>
        {row.quantity} {row.quantity === 1 ? 'pieza o caja' : 'piezas o cajas'}
        <CellNote>
          {row.lineCount} {row.lineCount === 1 ? 'producto' : 'productos'}
        </CellNote>
      </Td>
      <Td>
        {formatCents(row.totalCents)}
        {row.cashTenderedCents !== null && (
          <CellNote>Paga con {formatCents(row.cashTenderedCents)}</CellNote>
        )}
      </Td>
      <Td>
        <StatusBadge tone={row.stage.tone}>{row.stage.label}</StatusBadge>
        {row.stop?.reason && <CellNote>{row.stop.reason}</CellNote>}
      </Td>
      <Td>
        <span className="flex items-center gap-2">
          <ActionButton className="min-h-9 px-3" onClick={onProducts}>
            <PackageIcon size={16} />
            Productos
          </ActionButton>
          <RowActionsMenu
            label={`Más acciones de ${row.customerName}`}
            items={items}
          />
        </span>
      </Td>
    </tr>
  )
}
