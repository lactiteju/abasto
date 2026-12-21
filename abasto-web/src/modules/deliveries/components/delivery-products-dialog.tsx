import { useState } from 'react'

import { CellNote, DataTable, TableWrap, Td, Th } from '#/components/data-table'
import { LargeDialog } from '#/components/large-dialog'
import { ProductImage } from '#/components/product-image'
import {
  useDeliveryOrderActions,
  useOrderDetail,
} from '#/modules/deliveries/hooks/use-delivery-orders'
import {
  capReview,
  parseReview,
  reviewChanges,
  reviewTotal,
  startReview,
} from '#/modules/deliveries/lib/order-review'
import type { ReviewLine } from '#/modules/deliveries/lib/order-review'
import type { DeliveryOrderRow } from '#/modules/deliveries/services/delivery-orders'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { FieldInput } from '#/modules/inventory/components/form-controls'
import { formatCents } from '#/modules/pricing/lib/money'
import type { OrderDetail } from '#/modules/orders/services/order-reads'

type Props = {
  row: DeliveryOrderRow
  warehouseId: string
  date: string
  editable: boolean
  onClose: () => void
}

/** Products of one delivery order with photo; staff lower or remove what is out of stock, then mark it ready. */
export function DeliveryProductsDialog({
  row,
  warehouseId,
  date,
  editable,
  onClose,
}: Props) {
  const query = useOrderDetail(row.orderId)
  const title = `Pedido de ${row.customerName}`
  if (!query.data) {
    return (
      <LargeDialog
        wide
        title={title}
        description={
          query.isError ? 'No pudimos cargar el pedido.' : 'Cargando…'
        }
        onClose={onClose}
      >
        <span />
      </LargeDialog>
    )
  }
  return (
    <ReviewBody
      // A saved edit reloads the order: restart the draft from it.
      key={`${query.data.totalCents}:${query.data.lines.length}:${query.dataUpdatedAt}`}
      order={query.data}
      row={row}
      warehouseId={warehouseId}
      date={date}
      editable={editable}
      onClose={onClose}
    />
  )
}

function ReviewBody({
  order,
  row,
  warehouseId,
  date,
  editable,
  onClose,
}: Props & { order: OrderDetail }) {
  const actions = useDeliveryOrderActions(warehouseId, date)
  const [lines, setLines] = useState<ReviewLine[]>(() =>
    startReview(order.lines),
  )
  const [error, setError] = useState<string | null>(null)
  const total = reviewTotal(lines, order.deliveryFeeCents)
  const edited = lines.some((line) => parseReview(line) !== line.original)

  const patch = (index: number, quantity: string) =>
    setLines(lines.map((l, i) => (i === index ? { ...l, quantity } : l)))

  async function save() {
    const parsed = reviewChanges(lines)
    if (parsed.error) return setError(parsed.error)
    setError(null)
    if (parsed.changes?.length) {
      await actions.editLines(order.id, parsed.changes)
    }
  }

  return (
    <LargeDialog
      wide
      title={`Pedido de ${row.customerName}`}
      description={`${row.address} · ${row.stage.label}`}
      onClose={onClose}
    >
      <TableWrap className="max-h-[28rem] overflow-y-auto rounded-xl border border-[#f1ebe5]">
        <DataTable>
          <thead className="sticky top-0 z-10">
            <tr>
              <Th>Producto</Th>
              <Th>Presentación</Th>
              <Th>Cantidad</Th>
              <Th>Precio</Th>
              <Th>Importe</Th>
              {editable && (
                <Th>
                  <span className="sr-only">Quitar</span>
                </Th>
              )}
            </tr>
          </thead>
          <tbody>
            {order.lines.map((detail, index) => {
              const line = lines[index]
              const quantity = parseReview(line) ?? line.original
              const removed = quantity === 0
              return (
                <tr key={detail.id}>
                  <Td>
                    <span className="flex items-stretch gap-3">
                      <span className="flex min-h-[72px] w-[72px] shrink-0 items-center justify-center self-stretch overflow-hidden rounded-lg bg-[#faf9f7]">
                        <ProductImage
                          src={detail.imageUrl}
                          name={detail.productName}
                          className="size-full max-h-[96px] object-contain p-1 mix-blend-multiply"
                          placeholderClassName="size-7"
                        />
                      </span>
                      <span
                        className={removed ? 'line-through opacity-60' : ''}
                      >
                        <strong className="font-semibold">
                          {detail.productName}
                        </strong>
                        <CellNote>{detail.sku}</CellNote>
                        {removed && <CellNote>Se quitará del pedido.</CellNote>}
                      </span>
                    </span>
                  </Td>
                  <Td>{detail.presentationName}</Td>
                  <Td>
                    {editable ? (
                      <FieldInput
                        inputMode="numeric"
                        className="w-20"
                        aria-label={`Cantidad de ${detail.productName} (${detail.presentationName})`}
                        value={line.quantity}
                        onChange={(event) =>
                          patch(
                            index,
                            capReview(event.target.value, line.original),
                          )
                        }
                      />
                    ) : (
                      detail.quantity
                    )}
                    {editable && line.original !== quantity && (
                      <CellNote>Pidió {line.original}</CellNote>
                    )}
                  </Td>
                  <Td>{formatCents(detail.unitPriceCents)}</Td>
                  <Td>{formatCents(quantity * detail.unitPriceCents)}</Td>
                  {editable && (
                    <Td>
                      {removed ? (
                        <ActionButton
                          onClick={() => patch(index, String(line.original))}
                        >
                          Deshacer
                        </ActionButton>
                      ) : (
                        <ActionButton
                          aria-label={`Quitar ${detail.productName} (${detail.presentationName})`}
                          onClick={() => patch(index, '0')}
                        >
                          Quitar
                        </ActionButton>
                      )}
                    </Td>
                  )}
                </tr>
              )
            })}
            {order.deliveryFeeCents > 0 && (
              <tr>
                <Td>Envío a domicilio</Td>
                <Td />
                <Td>1</Td>
                <Td>{formatCents(order.deliveryFeeCents)}</Td>
                <Td>{formatCents(order.deliveryFeeCents)}</Td>
                {editable && <Td />}
              </tr>
            )}
          </tbody>
        </DataTable>
      </TableWrap>
      <p className="text-sm font-semibold">Total {formatCents(total)}</p>
      <p className="text-xs text-[#9c898f]">
        Los precios quedaron fijos al pedir. Solo puedes bajar o quitar producto
        que no haya; el cliente ve el total actualizado en la app.
      </p>
      {error && (
        <p role="alert" className="text-sm text-[#a1372e]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {editable && edited && (
          <ActionButton
            tone="primary"
            disabled={actions.pending}
            onClick={save}
          >
            Guardar cambios
          </ActionButton>
        )}
        {editable && !edited && row.stage.kind === 'review' && (
          <ActionButton
            tone="primary"
            disabled={actions.pending}
            onClick={async () => {
              if (await actions.setReady(order.id, true)) onClose()
            }}
          >
            Marcar listo
          </ActionButton>
        )}
        {editable && !edited && row.stage.kind === 'ready' && (
          <ActionButton
            disabled={actions.pending}
            onClick={async () => {
              if (await actions.setReady(order.id, false)) onClose()
            }}
          >
            Regresar a revisión
          </ActionButton>
        )}
        <ActionButton onClick={onClose}>Cerrar</ActionButton>
      </div>
    </LargeDialog>
  )
}
