import { ScaleIcon } from 'lucide-react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { stockLabel } from '#/modules/inventory/lib/order-rows'
import {
  ListBody,
  ListCell,
  ListHead,
  ListPanel,
  ListRow,
  ListTable,
} from '#/modules/inventory/components/list-panel'
import { SectionRow } from '#/modules/inventory/components/section-row'
import { formatCents } from '#/modules/inventory/lib/cents'
import { dateLabel } from '#/modules/inventory/lib/format'
import { pendingTypeLabels } from '#/modules/inventory/lib/pending-labels'
import type { ProductLabel } from '#/modules/inventory/components/movement-table'
import type {
  PendingBalance,
  PendingEntry,
} from '#/modules/inventory/services/supplier-pendings'

type SupplierPendingsTabProps = {
  restock: ReadonlyArray<PendingBalance>
  returns: ReadonlyArray<PendingBalance>
  credits: ReadonlyArray<PendingBalance>
  history: ReadonlyArray<PendingEntry>
  suppliers: ReadonlyMap<string, string>
  products: ReadonlyMap<string, ProductLabel>
  onReturn: (pending: PendingBalance) => void
  onScrap: (pending: PendingBalance) => void
}

/** What each supplier owes us, split in boxes to replenish and boxes to return, and how it was settled. */
export function SupplierPendingsTab({
  restock,
  returns,
  credits,
  history,
  suppliers,
  products,
  onReturn,
  onScrap,
}: SupplierPendingsTabProps) {
  return (
    <>
      <SectionRow
        title="Saldos de proveedores"
        description="Lo faltante se repone o se descuenta en el siguiente pedido; lo dañado o caducado se devuelve o se da por merma."
      />
      <BalanceSection
        title="Por reponer"
        description="Cajas que nunca llegaron."
        emptyTitle="Ningún proveedor te debe cajas"
        rows={restock}
      />
      <BalanceSection
        title="Por devolver"
        description="Cajas dañadas o caducadas que siguen contigo; no son inventario."
        emptyTitle="No tienes cajas por devolver"
        rows={returns}
        actions={[
          { label: 'Marcar como devuelto', onAction: onReturn },
          { label: 'Dar por merma', onAction: onScrap },
        ]}
      />
      <BalanceSection
        title="Descuentos a favor"
        description="Lo que el proveedor descontó por cajas devueltas; se elige al registrar el siguiente pedido."
        emptyTitle="No tienes descuentos a favor"
        rows={credits}
      />
      {history.length > 0 && (
        <>
          <h3 className="mt-8 mb-3 text-base font-[650] text-[#5f4a51]">
            Historial
          </h3>
          <ListPanel>
            <ListTable>
              <ListHead>
                {[
                  'Fecha',
                  'Proveedor',
                  'Producto',
                  'Movimiento',
                  'Cajas',
                  'Valor',
                ]}
              </ListHead>
              <ListBody>
                {history.map((entry) => {
                  const factor = products.get(entry.productId)?.pack.factor ?? 1
                  const count = Math.abs(entry.quantity) / factor
                  return (
                    <ListRow key={entry.id}>
                      <ListCell>
                        {dateLabel(new Date(entry.createdAt).toISOString())}
                      </ListCell>
                      <ListCell>
                        {suppliers.get(entry.supplierId) ?? 'Proveedor'}
                      </ListCell>
                      <ListCell>
                        {products.get(entry.productId)?.name ?? 'Producto'}
                      </ListCell>
                      <ListCell>{pendingTypeLabels[entry.type]}</ListCell>
                      <ListCell>
                        {entry.quantity > 0 ? '+' : '−'}
                        {count}
                      </ListCell>
                      <ListCell>
                        {formatCents(Math.abs(entry.valueCents))}
                      </ListCell>
                    </ListRow>
                  )
                })}
              </ListBody>
            </ListTable>
          </ListPanel>
        </>
      )}
    </>
  )
}

type BalanceSectionProps = {
  title: string
  description: string
  emptyTitle: string
  rows: ReadonlyArray<PendingBalance>
  /** Row actions; none for balances settled elsewhere (restock: on the next order). */
  actions?: ReadonlyArray<{
    label: string
    onAction: (pending: PendingBalance) => void
  }>
}

function BalanceSection({
  title,
  description,
  emptyTitle,
  rows,
  actions = [],
}: BalanceSectionProps) {
  if (!rows.length) {
    return (
      <section className="mt-4 first-of-type:mt-0">
        <p className="flex items-center gap-2 text-sm text-[#907e84]">
          <ScaleIcon size={16} />
          <strong className="font-[650] text-[#5f4a51]">{title}:</strong>
          {emptyTitle}
        </p>
      </section>
    )
  }
  return (
    <section className="mt-6 first-of-type:mt-0">
      <h3 className="mb-1 text-base font-[650] text-[#5f4a51]">{title}</h3>
      <p className="mb-3 text-xs text-[#9c898f]">{description}</p>
      <ListPanel>
        <ListTable>
          <ListHead>
            {[
              'Proveedor',
              'Producto',
              'Pedido',
              'Debe',
              'Valor',
              ...(actions.length ? [''] : []),
            ]}
          </ListHead>
          <ListBody>
            {rows.map((row) => (
              <ListRow key={row.pendingId}>
                <ListCell>
                  <strong className="text-[#5f4a51]">{row.supplierName}</strong>
                </ListCell>
                <ListCell>
                  {row.productName}
                  <small className="block text-[#907e84]">{row.sku}</small>
                </ListCell>
                <ListCell>{row.originCode}</ListCell>
                <ListCell>
                  {stockLabel(row.owedQuantity, row.boxFactor)}
                </ListCell>
                <ListCell>{formatCents(row.owedValueCents)}</ListCell>
                {actions.length > 0 && (
                  <ListCell>
                    <span className="flex flex-wrap justify-end gap-2">
                      {actions.map(({ label, onAction }) => (
                        <ActionButton
                          key={label}
                          className="min-h-9 px-3"
                          onClick={() => onAction(row)}
                        >
                          {label}
                        </ActionButton>
                      ))}
                    </span>
                  </ListCell>
                )}
              </ListRow>
            ))}
          </ListBody>
        </ListTable>
      </ListPanel>
    </section>
  )
}
