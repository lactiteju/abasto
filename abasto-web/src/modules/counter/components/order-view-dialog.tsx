import { useEffect, useState } from 'react'

import { ActionButton } from '#/modules/counter/components/action-button'
import { OrderAddProducts } from '#/modules/counter/components/order-add-products'
import { CounterDialog } from '#/modules/counter/components/counter-dialog'
import {
  CellNote,
  DataTable,
  TableWrap,
  Td,
  Th,
} from '#/modules/counter/components/data-table'
import { ExpiredSaleDialog } from '#/modules/counter/components/expired-sale-dialog'
import { PaymentStep } from '#/modules/counter/components/payment-step'
import { RemissionNoteButton } from '#/modules/counter/components/remission-note-button'
import { ReceiptView } from '#/modules/counter/components/receipt-view'
import { ReopenSaleButton } from '#/modules/counter/components/reopen-sale-button'
import { StatusBadge } from '#/modules/counter/components/status-badge'
import { messageOf } from '#/hooks/use-action-runner'
import { useOrderActions } from '#/modules/counter/hooks/use-order-actions'
import { businessDate } from '#/lib/utils/format'
import { expiredInOrder } from '#/modules/counter/lib/expired-stock'
import {
  appliedRuleLabel,
  deliveryDayLabel,
  reservedNote,
  hasCustomerRule,
  orderCode,
} from '#/modules/counter/lib/order-format'
import {
  availableActions,
  chargeGate,
  statusHint,
} from '#/modules/counter/lib/order-status'
import type { SellableOption } from '#/modules/counter/lib/sellable'
import type { PickupWithReceipt } from '#/modules/counter/server/pickup'
import { formatCents } from '#/modules/pricing/lib/money'
import type { OrderDetail } from '#/modules/orders/services/order-reads'

type OrderViewDialogProps = {
  orderId: string
  /** Products with stock, for adding to a reserved order. */
  sellable: Array<SellableOption>
  now: Date
  warehouseName: string
  /** The warehouse's drawer is open, so cash can be collected. */
  drawerOpen: boolean
  /** Owner only: shows «Editar venta» on a delivered order. */
  canReopen: boolean
  /** Opens on the payment step (the row's «Cobrar y entregar»). */
  startPaying?: boolean
  onClose: () => void
}

/** One order with frozen prices, the rule applied, lot allocations and its actions. */
export function OrderViewDialog({
  orderId,
  sellable,
  now,
  warehouseName,
  drawerOpen,
  canReopen,
  startPaying = false,
  onClose,
}: OrderViewDialogProps) {
  const actions = useOrderActions()
  const [order, setOrder] = useState<OrderDetail>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [paying, setPaying] = useState(startPaying)
  /** The cashier accepted delivering the order's past-expiry units. */
  const [confirmExpired, setConfirmExpired] = useState(false)
  const [adding, setAdding] = useState(false)
  const [receipt, setReceipt] = useState<PickupWithReceipt>()

  useEffect(() => {
    actions
      .detail(orderId)
      .then(setOrder, (failure) => setError(messageOf(failure)))
    // Loaded once per order.
  }, [orderId])

  async function act(
    run: (id: string) => Promise<{ data: OrderDetail } | undefined>,
  ) {
    setBusy(true)
    const result = await run(orderId)
    setBusy(false)
    setConfirmCancel(false)
    if (result) setOrder(result.data)
  }

  if (!order) {
    return (
      <CounterDialog title="Pedido" description="Cargando…" onClose={onClose}>
        {error && <p className="text-sm text-[#a1372e]">{error}</p>}
      </CounterDialog>
    )
  }
  if (receipt) {
    return (
      <CounterDialog
        title="Pedido entregado"
        description="Resumen del cobro."
        onClose={onClose}
      >
        <ReceiptView
          result={receipt}
          customerName={order.customerName}
          onDone={onClose}
        />
      </CounterDialog>
    )
  }
  const allowed = availableActions(order.status, order.fulfillment)
  const gate = chargeGate(order.status, drawerOpen, order.fulfillment)
  const expired = expiredInOrder(order.lines, businessDate(now))
  const showRules = hasCustomerRule(order.lines)

  return (
    <CounterDialog
      wide
      title={`${orderCode(order.id)} · ${order.customerName}`}
      description={statusHint(order.status)}
      onClose={onClose}
    >
      <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#8d6f79]">
        <StatusBadge status={order.status} />
        {order.deliveryDate && (
          <span>Entrega {deliveryDayLabel(order.deliveryDate)}</span>
        )}
        {order.status === 'Reservado' && (
          <span>{reservedNote(order, now)}</span>
        )}
        <span>Total {formatCents(order.totalCents)}</span>
        {order.notes && <span>Nota: {order.notes}</span>}
      </div>
      <TableWrap>
        <DataTable>
          <thead>
            <tr>
              <Th>Producto</Th>
              <Th>Cantidad</Th>
              {showRules && <Th>Precio de lista</Th>}
              <Th>Precio final</Th>
              {showRules && <Th>Condición aplicada</Th>}
              <Th>Importe</Th>
              <Th>Lotes</Th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((line) => (
              <tr key={line.id}>
                <Td>
                  {line.productName}
                  <CellNote>
                    {line.sku} · {line.presentationName}
                  </CellNote>
                </Td>
                <Td>{line.quantity}</Td>
                {showRules && <Td>{formatCents(line.listPriceCents)}</Td>}
                <Td>{formatCents(line.unitPriceCents)}</Td>
                {showRules && <Td>{appliedRuleLabel(line.rule)}</Td>}
                <Td>{formatCents(line.lineTotalCents)}</Td>
                <Td className="whitespace-normal">
                  {line.allocations.map((a) => (
                    <CellNote key={a.lotId} className="mt-0">
                      {a.lotCode} × {a.quantity}
                      {a.expiresOn ? ` · vence ${a.expiresOn}` : ''}
                    </CellNote>
                  ))}
                </Td>
              </tr>
            ))}
            {order.deliveryFeeCents > 0 && (
              <tr>
                <Td>Envío a domicilio</Td>
                <Td>1</Td>
                {showRules && <Td />}
                <Td>{formatCents(order.deliveryFeeCents)}</Td>
                {showRules && <Td />}
                <Td>{formatCents(order.deliveryFeeCents)}</Td>
                <Td />
              </tr>
            )}
          </tbody>
        </DataTable>
      </TableWrap>
      <p className="text-xs text-[#9c898f]">
        Los precios quedaron fijos al reservar. Cantidades en presentaciones;
        los lotes muestran unidades base.
      </p>
      {confirmCancel ? (
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm">
            ¿Cancelar este pedido? Se libera el producto apartado.
          </span>
          <ActionButton
            disabled={busy}
            className="border-transparent bg-[#a1372e] text-white hover:bg-[#8c2e26]"
            onClick={() => act(actions.cancel)}
          >
            Sí, cancelar pedido
          </ActionButton>
          <ActionButton onClick={() => setConfirmCancel(false)}>
            No, volver
          </ActionButton>
        </div>
      ) : adding ? (
        <OrderAddProducts
          order={order}
          sellable={sellable}
          onSaved={(updated) => {
            setOrder(updated)
            setConfirmExpired(false)
            setAdding(false)
          }}
          onCancel={() => setAdding(false)}
        />
      ) : paying && allowed.pickup && expired.length > 0 && !confirmExpired ? (
        <ExpiredSaleDialog
          items={expired}
          title="¿Entregar producto vencido?"
          description="Este pedido lleva producto con la caducidad pasada:"
          confirmLabel="Entregar vencido"
          onConfirm={() => setConfirmExpired(true)}
          onClose={() => setPaying(false)}
        />
      ) : paying && allowed.pickup ? (
        <PaymentStep
          totalCents={order.totalCents}
          drawerOpen={drawerOpen}
          confirm={(payment) =>
            actions.pickup(order.id, payment, confirmExpired)
          }
          onPaid={setReceipt}
          onBack={() => {
            setPaying(false)
            setConfirmExpired(false)
          }}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {allowed.pickup && (
            <ActionButton
              tone="primary"
              disabled={busy || !gate.enabled}
              onClick={() => setPaying(true)}
            >
              Entregar (recoge el cliente)
            </ActionButton>
          )}
          {gate.notice && (
            <p role="status" className="text-sm text-[#a1372e]">
              {gate.notice}
            </p>
          )}
          {allowed.pickup && (
            <ActionButton disabled={busy} onClick={() => setAdding(true)}>
              Editar pedido
            </ActionButton>
          )}
          {canReopen && order.status === 'Recogido' && (
            <ReopenSaleButton
              orderId={order.id}
              totalCents={order.totalCents}
              onReopened={(reopened) => {
                setOrder(reopened)
                setAdding(true)
              }}
            />
          )}
          {(order.status === 'Recogido' || order.status === 'Reservado') && (
            <RemissionNoteButton
              orderId={order.id}
              order={order}
              warehouseName={warehouseName}
            />
          )}
          {allowed.cancel && (
            <ActionButton
              disabled={busy}
              onClick={() => setConfirmCancel(true)}
            >
              Cancelar pedido
            </ActionButton>
          )}
        </div>
      )}
    </CounterDialog>
  )
}
