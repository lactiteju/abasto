import { useEffect, useState } from 'react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'
import {
  ListBody,
  ListCell,
  ListHead,
  ListPanel,
  ListRow,
  ListTable,
} from '#/modules/inventory/components/list-panel'
import { useInventoryActions } from '#/modules/inventory/hooks/use-inventory-actions'
import { formatCents } from '#/modules/inventory/lib/cents'
import {
  orderDetailNotes,
  orderDetailRow,
} from '#/modules/inventory/lib/order-detail-rows'
import { boxCountLabel } from '#/modules/inventory/lib/order-rows'
import type {
  SupplierOrder,
  SupplierOrderSummary,
} from '#/modules/inventory/services/supplier-orders'

type OrderDetailDialogProps = {
  order: SupplierOrderSummary
  /** Opens the editor with the loaded order; absent for users who cannot manage the warehouse. */
  onEdit?: (order: SupplierOrder) => void
  onClose: () => void
}

const priceTone = { up: 'text-[#b26a00]', down: 'text-[#2e7d4f]' } as const

/** Read-only view of an order: what was ordered, what arrived and the price charged. */
export function OrderDetailDialog({
  order,
  onEdit,
  onClose,
}: OrderDetailDialogProps) {
  const actions = useInventoryActions()
  const [detail, setDetail] = useState<SupplierOrder>()

  useEffect(() => {
    let current = true
    void actions.loadOrder(order.id).then((loaded) => {
      if (!current) return
      if (!loaded) return onClose()
      setDetail(loaded)
    })
    return () => {
      current = false
    }
  }, [order.id])

  const notes = detail ? orderDetailNotes(detail) : null
  const received = detail?.status === 'Recibido'
  const count = (boxes: number | null, factor: number, pieces = 0) => {
    if (boxes === null) return '—'
    if (!pieces) return boxCountLabel(boxes, factor)
    return boxes
      ? `${boxCountLabel(boxes, factor)} + ${pieces} pz`
      : `${pieces} pz`
  }

  return (
    <InventoryDialog
      title="Detalle del pedido"
      eyebrow={order.supplierName.toUpperCase()}
      description={`${order.code} · ${order.status}`}
      size="wide"
      onClose={onClose}
    >
      {!detail ? (
        <p className="py-6 text-center text-sm text-[#907e84]">Cargando…</p>
      ) : (
        <div className="grid gap-4">
          <ListPanel className="max-h-[360px] overflow-auto group-data-maximized/dialog:max-h-none">
            <ListTable className="min-w-[860px]">
              <ListHead>
                {[
                  'Producto',
                  'Pedidas',
                  'Piezas',
                  'Buenas',
                  'Faltantes',
                  'Dañadas',
                  'Costo por pieza',
                  'Total',
                ]}
              </ListHead>
              <ListBody>
                {detail.lines.map((line) => {
                  const row = orderDetailRow(line)
                  const factor = line.boxFactor
                  return (
                    <ListRow key={row.id} className="align-top">
                      <ListCell>
                        <strong>{row.productName}</strong>
                        <small className="block text-[#907e84]">
                          {row.sku}
                        </small>
                        {!row.ordered && (
                          <small className="mt-1 inline-block rounded-full bg-[#f3e9d7] px-2 py-0.5 text-[11px] font-[650] text-[#7a5a14]">
                            Sin pedido
                          </small>
                        )}
                      </ListCell>
                      <ListCell>
                        {count(row.orderedBoxes, factor, row.orderedPieces)}
                      </ListCell>
                      <ListCell className="tabular-nums">
                        {row.orderedBoxes === null
                          ? '—'
                          : `${orderedUnits(line).toLocaleString('es-MX')} pz`}
                      </ListCell>
                      <ListCell>{row.goodText}</ListCell>
                      <ListCell>{row.missingText}</ListCell>
                      <ListCell>{row.damagedText}</ListCell>
                      <ListCell>
                        <strong
                          className={
                            row.priceDelta ? priceTone[row.priceDelta] : ''
                          }
                        >
                          ${row.pricePerPieceText}
                        </strong>
                        {row.orderedPriceText && (
                          <small className="block text-[#907e84]">
                            Pedido a ${row.orderedPriceText}
                          </small>
                        )}
                      </ListCell>
                      <ListCell>
                        <strong>{formatCents(row.totalCents)}</strong>
                      </ListCell>
                    </ListRow>
                  )
                })}
              </ListBody>
            </ListTable>
          </ListPanel>

          {received && notes && (notes.repriced > 0 || notes.unordered > 0) && (
            <p className="text-xs text-[#907e84]">
              {[
                notes.repriced > 0 &&
                  `${notes.repriced} con precio distinto al pedido`,
                notes.unordered > 0 && `${notes.unordered} sin pedido`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}

          <p className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-sm text-[#5f4a51]">
            <span>
              Total en piezas{' '}
              <strong>
                {detail.lines
                  .reduce((sum, line) => sum + orderedUnits(line), 0)
                  .toLocaleString('es-MX')}{' '}
                pz
              </strong>
            </span>
            <span>
              Total del pedido{' '}
              <strong>{formatCents(detail.totalCostCents)}</strong>
            </span>
            {detail.discountCents > 0 && (
              <span>
                Descuento por faltantes{' '}
                <strong>−{formatCents(detail.discountCents)}</strong>
              </span>
            )}
            <span>
              A pagar <strong>{formatCents(detail.payableCents)}</strong>
            </span>
          </p>

          <DialogActions>
            {onEdit && detail.status === 'Pedido' && (
              <ActionButton type="button" onClick={() => onEdit(detail)}>
                Editar pedido
              </ActionButton>
            )}
            <ActionButton type="button" tone="primary" onClick={onClose}>
              Cerrar
            </ActionButton>
          </DialogActions>
        </div>
      )}
    </InventoryDialog>
  )
}

/** Pieces ordered on one line: boxes × pieces per box + loose pieces. */
function orderedUnits(line: {
  ordered: boolean
  boxes: number
  pieces: number
  boxFactor: number
}) {
  return line.ordered
    ? line.boxes * Math.max(line.boxFactor, 1) + line.pieces
    : 0
}
