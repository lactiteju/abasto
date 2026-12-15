import {
  EyeIcon,
  PackageCheckIcon,
  PlusIcon,
  TruckIcon,
  XIcon,
} from 'lucide-react'
import { useState } from 'react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { EmptyPanel } from '#/modules/inventory/components/empty-panel'
import { FieldSelect } from '#/modules/inventory/components/form-controls'
import {
  ListBody,
  ListCell,
  ListHead,
  ListPanel,
  ListRow,
  ListTable,
} from '#/modules/inventory/components/list-panel'
import { SectionRow } from '#/modules/inventory/components/section-row'
import { StockBadge } from '#/modules/inventory/components/stock-badge'
import { formatCents } from '#/modules/inventory/lib/cents'
import { dateLabel } from '#/modules/inventory/lib/format'
import { showsPayable } from '#/modules/inventory/lib/order-payable'
import {
  orderFilterLabels,
  orderFilters,
  sortOrdersForFilter,
} from '#/modules/inventory/lib/pending-labels'
import type { PurchaseStatus } from '#/modules/inventory/db/schema'
import type { SupplierOrderSummary } from '#/modules/inventory/services/supplier-orders'

type SupplierOrdersTabProps = {
  orders: ReadonlyArray<SupplierOrderSummary>
  canManage: boolean
  onNew: () => void
  onDetail: (order: SupplierOrderSummary) => void
  onReceive: (order: SupplierOrderSummary) => void
  onCancel: (order: SupplierOrderSummary) => void
}

/** What a received order lacked: units that did not arrive or came damaged. */
function Shortages({ order }: { order: SupplierOrderSummary }) {
  const notes = [
    order.missingQuantity > 0 &&
      `Faltaron ${order.missingQuantity} pzas (${formatCents(order.missingValueCents)})`,
    order.damagedQuantity > 0 &&
      `Dañadas ${order.damagedQuantity} pzas (${formatCents(order.damagedValueCents)})`,
  ].filter(Boolean)
  if (!notes.length) return null
  return <small className="block text-[#907e84]">{notes.join(' · ')}</small>
}

const PAGE = 20

/** Queue of supplier orders of the warehouse; shows the waiting ones by default. */
export function SupplierOrdersTab({
  orders,
  canManage,
  onNew,
  onDetail,
  onReceive,
  onCancel,
}: SupplierOrdersTabProps) {
  const [filter, setFilter] = useState<PurchaseStatus | 'Todos'>('Pedido')
  const [shown, setShown] = useState(PAGE)
  const matching = sortOrdersForFilter(orders, filter)
  const visible = matching.slice(0, shown)
  const received = filter === 'Recibido'
  return (
    <>
      <SectionRow
        title="Por recibir"
        description="Pedidos a proveedores que esperan llegar."
      />
      <div className="mb-4 max-w-[220px]">
        <FieldSelect
          aria-label="Estado del pedido"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value as PurchaseStatus | 'Todos')
            setShown(PAGE)
          }}
        >
          {orderFilters.map((option) => (
            <option key={option} value={option}>
              {orderFilterLabels[option]}
            </option>
          ))}
        </FieldSelect>
      </div>
      {visible.length ? (
        <ListPanel>
          <ListTable>
            <ListHead>
              {[
                'Proveedor',
                'Estado',
                received ? 'Fecha de recepción' : 'Entrega esperada',
                'Productos',
                'Total',
                '',
              ]}
            </ListHead>
            <ListBody>
              {visible.map((order) => (
                <ListRow key={order.id}>
                  <ListCell>
                    <strong className="text-[#5f4a51]">
                      {order.supplierName}
                    </strong>
                    {order.reference && (
                      <small className="block text-[#907e84]">
                        {order.reference}
                      </small>
                    )}
                  </ListCell>
                  <ListCell>
                    <StockBadge value={order.status} />
                  </ListCell>
                  <ListCell>
                    {received
                      ? order.receivedAt
                        ? dateLabel(order.receivedAt.toISOString())
                        : '—'
                      : order.expectedOn
                        ? dateLabel(order.expectedOn)
                        : '—'}
                  </ListCell>
                  <ListCell>{order.lineCount}</ListCell>
                  <ListCell>
                    {formatCents(order.totalCostCents)}
                    {showsPayable(order) && (
                      <small className="block text-[#907e84]">
                        a pagar {formatCents(order.payableCents)}
                      </small>
                    )}
                    {order.status === 'Recibido' && <Shortages order={order} />}
                  </ListCell>
                  <ListCell>
                    <span className="flex flex-wrap justify-end gap-2">
                      <ActionButton
                        tone="secondary"
                        className="min-h-9 px-3"
                        onClick={() => onDetail(order)}
                      >
                        <EyeIcon size={17} />
                        Ver detalle
                      </ActionButton>
                      {canManage && order.status === 'Pedido' && (
                        <>
                          <ActionButton
                            tone="primary"
                            className="min-h-9 px-3"
                            onClick={() => onReceive(order)}
                          >
                            <PackageCheckIcon size={17} />
                            Recibir
                          </ActionButton>
                          <ActionButton
                            className="min-h-9 px-3"
                            onClick={() => onCancel(order)}
                          >
                            <XIcon size={17} />
                            Cancelar
                          </ActionButton>
                        </>
                      )}
                    </span>
                  </ListCell>
                </ListRow>
              ))}
            </ListBody>
          </ListTable>
          {matching.length > visible.length && (
            <div className="flex justify-center p-3">
              <ActionButton onClick={() => setShown((n) => n + PAGE)}>
                Mostrar más ({matching.length - visible.length})
              </ActionButton>
            </div>
          )}
        </ListPanel>
      ) : (
        <EmptyPanel
          icon={TruckIcon}
          title={
            filter === 'Pedido' ? 'No hay pedidos por recibir' : 'Sin pedidos'
          }
          description={
            canManage
              ? 'Pide mercancía a un proveedor y aparecerá aquí hasta que llegue.'
              : 'Los pedidos de este almacén aparecerán aquí.'
          }
        >
          {canManage && (
            <ActionButton tone="primary" onClick={onNew}>
              <PlusIcon size={19} />
              Nuevo pedido
            </ActionButton>
          )}
        </EmptyPanel>
      )}
    </>
  )
}
