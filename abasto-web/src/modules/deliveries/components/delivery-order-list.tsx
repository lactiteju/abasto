import { DataTable, TableWrap, Td, Th } from '#/components/data-table'
import { StatusBadge } from '#/components/status-badge'
import { orderCode } from '#/modules/counter/lib/order-format'
import { openOnRowKey } from '#/modules/counter/lib/order-row-menu'
import { DeliveryOrderActions } from '#/modules/deliveries/components/delivery-order-actions'
import type { OrderHandlers } from '#/modules/deliveries/components/delivery-order-actions'
import { isEditable } from '#/modules/deliveries/lib/order-stage'
import type { DeliveryOrderRow } from '#/modules/deliveries/services/delivery-orders'
import { formatCents } from '#/modules/pricing/lib/money'
import { formatKm } from '#/modules/routes/lib/route-format'

type Props = OrderHandlers & {
  rows: ReadonlyArray<DeliveryOrderRow>
  picked: ReadonlySet<string>
  onPick: (orderIds: ReadonlyArray<string>, picked: boolean) => void
  pending: boolean
}

/** Delivery orders of a day: a table on wide screens, cards on the phone. */
export function DeliveryOrderList({
  rows,
  picked,
  onPick,
  pending,
  ...handlers
}: Props) {
  const pickable = rows
    .filter(({ stage }) => isEditable(stage))
    .map(({ orderId }) => orderId)
  const chosen = pickable.filter((id) => picked.has(id)).length
  const pickAll = (
    <PickBox
      label="Elegir todos los pedidos por salir"
      checked={chosen > 0 && chosen === pickable.length}
      mixed={chosen > 0 && chosen < pickable.length}
      onChange={(next) => onPick(pickable, next)}
    />
  )
  const boxOf = (row: DeliveryOrderRow) =>
    isEditable(row.stage) && (
      <PickBox
        label={`Elegir pedido de ${row.customerName}`}
        checked={picked.has(row.orderId)}
        onChange={(next) => onPick([row.orderId], next)}
      />
    )
  const open = (row: DeliveryOrderRow) => () => handlers.onProducts(row)

  return (
    <div className="@container">
      <div className="grid gap-2.5 @3xl:hidden">
        {pickable.length > 1 && (
          <div className="flex min-h-11 items-center gap-1 pl-[5px] text-sm text-ink-muted">
            {pickAll}
            <span aria-hidden>Elegir todos</span>
          </div>
        )}
        <ul className="grid gap-2.5">
          {rows.map((row) => (
            <li
              key={row.orderId}
              tabIndex={0}
              onClick={open(row)}
              onKeyDown={openOnRowKey(open(row))}
              className="grid cursor-pointer gap-3 rounded-xl border border-panel-border bg-white p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <div className="flex items-start gap-1 [&>label]:-ml-3">
                {boxOf(row)}
                <div className="min-w-0 flex-1">
                  <Identity row={row} />
                </div>
                <Money row={row} />
              </div>
              <Place row={row} />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Stage row={row} />
                <div className="ml-auto">
                  <DeliveryOrderActions
                    row={row}
                    pending={pending}
                    {...handlers}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <TableWrap className="hidden rounded-xl border border-panel-border bg-white @3xl:block">
        <DataTable>
          <thead>
            <tr>
              <Th className="w-14 py-0 md:py-0 md:pr-0 md:pl-2">
                {pickable.length > 0 && pickAll}
              </Th>
              <Th>Pedido</Th>
              <Th>Entrega</Th>
              <Th>Estado</Th>
              <Th className="text-right">Total</Th>
              <Th className="md:pr-5">
                <span className="sr-only">Acciones</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.orderId}
                tabIndex={0}
                onClick={open(row)}
                onKeyDown={openOnRowKey(open(row))}
                data-picked={picked.has(row.orderId) || undefined}
                className="cursor-pointer transition-colors outline-none hover:bg-[#fdfaf6] focus-visible:bg-[#fdfaf6] focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset data-picked:bg-[#f8f4fb]"
              >
                <Td className="w-14 first:min-w-0 md:pr-0 md:pl-2">
                  {boxOf(row)}
                </Td>
                <Td className="whitespace-normal">
                  <Identity row={row} />
                </Td>
                <Td className="max-w-[340px] whitespace-normal">
                  <Place row={row} />
                </Td>
                <Td>
                  <Stage row={row} />
                </Td>
                <Td className="text-right">
                  <Money row={row} />
                </Td>
                <Td className="md:pr-5">
                  <DeliveryOrderActions
                    row={row}
                    pending={pending}
                    {...handlers}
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

/** Checkbox with a 44px target; it never opens the row that wraps it. */
function PickBox({
  label,
  checked,
  mixed = false,
  onChange,
}: {
  label: string
  checked: boolean
  mixed?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label
      className="-my-3 flex size-11 shrink-0 cursor-pointer items-center justify-center"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <input
        type="checkbox"
        className="size-[18px] cursor-pointer accent-[#5b2a86]"
        aria-label={label}
        checked={checked}
        ref={(node) => {
          if (node) node.indeterminate = mixed
        }}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}

function Identity({ row }: { row: DeliveryOrderRow }) {
  return (
    <>
      <strong className="block text-sm font-[650] text-ink-figure">
        {row.customerName}
      </strong>
      <span className="mt-0.5 flex flex-wrap gap-x-2.5 text-xs text-ink-muted tabular-nums">
        <span>{orderCode(row.orderId)}</span>
        <span>
          {row.lineCount} {row.lineCount === 1 ? 'producto' : 'productos'}
        </span>
      </span>
    </>
  )
}

function Place({ row }: { row: DeliveryOrderRow }) {
  return (
    <div className="text-[13px] leading-normal text-ink-row">
      {row.address}
      <span className="block text-xs text-ink-muted">
        {row.references && `${row.references} · `}
        <a
          href={`tel:${row.phone}`}
          className="whitespace-nowrap text-ink-link underline-offset-2 hover:underline"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          {row.phone}
        </a>
        {' · '}
        <span className="whitespace-nowrap">{formatKm(row.distanceKm)}</span>
      </span>
    </div>
  )
}

function Stage({ row }: { row: DeliveryOrderRow }) {
  return (
    <div className="grid justify-items-start gap-1">
      <StatusBadge tone={row.stage.tone}>{row.stage.label}</StatusBadge>
      {stageNote(row) && (
        <span className="text-xs text-ink-muted">{stageNote(row)}</span>
      )}
    </div>
  )
}

/** Why the stage is what it is: the failure, or a rider given from Ventas. */
function stageNote(row: DeliveryOrderRow) {
  if (row.stop?.reason) return row.stop.reason
  if (row.stop || !row.riderName) return null
  if (row.stage.kind === 'assigned') return 'Salió desde Ventas'
  return isEditable(row.stage) ? `Ventas lo dio a ${row.riderName}` : null
}

function Money({ row }: { row: DeliveryOrderRow }) {
  return (
    <div className="shrink-0 text-right tabular-nums">
      <strong className="block text-[15px] font-[650] text-ink-figure">
        {formatCents(row.totalCents)}
      </strong>
      {row.cashTenderedCents !== null && (
        <span className="mt-0.5 block text-xs text-ink-muted">
          Paga con {formatCents(row.cashTenderedCents)}
        </span>
      )}
    </div>
  )
}
