import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { SearchBox } from '#/components/search-box'
import { SupplierSelect } from '#/components/supplier-select'

import { ActionButton } from '#/modules/counter/components/action-button'
import {
  CellNote,
  DataTable,
  TableWrap,
  Td,
  Th,
} from '#/modules/counter/components/data-table'
import { ExpiredSaleDialog } from '#/modules/counter/components/expired-sale-dialog'
import { FieldInput } from '#/modules/counter/components/form-controls'
import { useOrderActions } from '#/modules/counter/hooks/use-order-actions'
import { useOrderQuote } from '#/modules/counter/hooks/use-order-quote'
import {
  expiredLabel,
  findExpiredEditUse,
  withExpiredStock,
} from '#/modules/counter/lib/expired-stock'
import {
  parseQuantity,
  typeLineQuantity,
} from '#/modules/counter/lib/order-draft'
import type { DraftLine } from '#/modules/counter/lib/order-draft'
import {
  capEditQuantity,
  draftToEdit,
  editQuantityMax,
  initialEdits,
  isChanged,
  isRemoved,
  removeEdit,
  restoreEdit,
  setEditQuantity,
  stockBalance,
} from '#/modules/counter/lib/order-edit-draft'
import { editPricing } from '#/modules/counter/lib/order-edit-pricing'
import {
  capQuantityToStock,
  findStockShortages,
  stockShortageMessage,
} from '#/modules/counter/lib/order-stock'
import {
  filterSellable,
  groupSellable,
  productAvailabilityLabel,
  sellableSuppliers,
} from '#/modules/counter/lib/sellable'
import type { SellableOption } from '#/modules/counter/lib/sellable'
import { businessDate } from '#/lib/utils/format'
import { normalize } from '#/modules/inventory/lib/format'
import { formatCents } from '#/modules/pricing/lib/money'
import type { OrderDetail } from '#/modules/orders/services/order-reads'

type OrderAddProductsProps = {
  order: OrderDetail
  sellable: Array<SellableOption>
  onSaved: (order: OrderDetail) => void
  onCancel: () => void
}

/**
 * Edit mode of a reserved order: change the boxes or pieces of each line
 * (lower, raise or remove it) and search other products to add. Saving
 * releases or reserves the difference in one step. Past-expiry units can be
 * typed too: saving asks before taking them.
 */
export function OrderAddProducts({
  order,
  sellable: currentStock,
  onSaved,
  onCancel,
}: OrderAddProductsProps) {
  const actions = useOrderActions()
  const sellable = useMemo(() => withExpiredStock(currentStock), [currentStock])
  const [askingExpired, setAskingExpired] = useState(false)
  const [edits, setEdits] = useState(() => initialEdits(order.lines))
  const [lines, setLines] = useState<Array<DraftLine>>([])
  const [query, setQuery] = useState('')
  const [lineQuery, setLineQuery] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [capped, setCapped] = useState<Partial<Record<string, number>>>({})
  const quote = useOrderQuote(order.warehouseId, order.customerId, lines)
  const quoted = new Map(
    quote.status === 'ready'
      ? quote.quote.lines.map((line) => [line.presentationId, line])
      : [],
  )
  const pricing = editPricing(order.lines, edits, lines, quoted)
  const lineOf = new Map(lines.map((line) => [line.presentationId, line]))
  const inOrder = new Map(
    order.lines.map((line) => [line.presentationId, line.quantity]),
  )
  // Units freed by lowering lines can cover what is added; raises use stock too.
  const balance = stockBalance(edits)
  const adjusted = new Map(
    sellable.map((option) => [
      option.presentationId,
      {
        ...option,
        availableBase:
          option.availableBase + (balance.get(option.productId) ?? 0),
      },
    ]),
  )
  const shortages = findStockShortages(lines, adjusted)
  const expiredUse = findExpiredEditUse(
    order.lines,
    edits,
    lines,
    new Map(sellable.map((option) => [option.presentationId, option])),
    businessDate(),
  )
  const availableOf = new Map(
    sellable.map((option) => [option.productId, option.availableBase]),
  )
  const addedBase = (productId: string) =>
    lines.reduce((sum, line) => {
      const option = adjusted.get(line.presentationId)
      return option?.productId === productId
        ? sum + (parseQuantity(line.quantity) ?? 0) * option.factor
        : sum
    }, 0)
  function typeEdit(presentationId: string, productId: string, text: string) {
    const max = editQuantityMax(
      edits,
      availableOf,
      presentationId,
      addedBase(productId),
    )
    const next = capEditQuantity(text, max)
    setCapped((current) => {
      const { [presentationId]: _drop, ...rest } = current
      return next.capped ? { ...rest, [presentationId]: max } : rest
    })
    setEdits((current) =>
      setEditQuantity(current, presentationId, next.quantity),
    )
  }
  const raisedShort = (productId: string) =>
    (availableOf.get(productId) ?? 0) + (balance.get(productId) ?? 0) < 0
  const suppliers = useMemo(() => sellableSuppliers(sellable), [sellable])
  const products = useMemo(() => groupSellable(sellable), [sellable])
  const visible = filterSellable(products, { query, supplierId })
  const lineNeedle = normalize(lineQuery.trim())
  const lineMatches = (index: number) => {
    const detail = order.lines[index]
    return (
      !lineNeedle ||
      [detail.productName, detail.sku, detail.presentationName].some((text) =>
        normalize(text).includes(lineNeedle),
      )
    )
  }
  const visibleLines = edits.flatMap((edit, index) =>
    lineMatches(index) ? [{ edit, index }] : [],
  )

  function quantityInput(
    option: SellableOption | null,
    label: string,
    blocked: boolean,
    productName: string,
  ) {
    const price = option && pricing.added.get(option.presentationId)
    return (
      <label className="grid gap-1 text-xs text-[#907e84]">
        {label}
        <FieldInput
          inputMode="numeric"
          aria-label={`Agregar ${label.toLowerCase()} de ${productName}`}
          placeholder="0"
          className="w-20"
          disabled={!option || blocked || inOrder.has(option.presentationId)}
          value={
            option ? (lineOf.get(option.presentationId)?.quantity ?? '') : ''
          }
          onChange={(event) =>
            option &&
            setLines((current) =>
              typeLineQuantity(
                current,
                option.presentationId,
                capQuantityToStock(
                  current,
                  adjusted,
                  option.presentationId,
                  event.target.value,
                ),
              ),
            )
          }
        />
        {option && inOrder.has(option.presentationId) && (
          <span>En el pedido: {inOrder.get(option.presentationId)}</span>
        )}
        {option && !inOrder.has(option.presentationId) && (
          <span>
            {formatCents(
              quoted.get(option.presentationId)?.unitPriceCents ??
                option.priceCents,
            )}
            {price && ` · Subtotal ${formatCents(price.subtotalCents)}`}
          </span>
        )}
      </label>
    )
  }

  async function save(confirmExpired: boolean) {
    setAskingExpired(false)
    const parsed = draftToEdit(edits, lines)
    if (!parsed.ok) {
      toast.error(parsed.message)
      return
    }
    if (expiredUse.length && !confirmExpired) {
      setAskingExpired(true)
      return
    }
    const result = await actions.editOrder(
      order.id,
      parsed.value.changes,
      parsed.value.add,
      confirmExpired,
    )
    if (result) onSaved(result.data)
  }

  return (
    <section
      aria-label="Editar pedido"
      className="grid gap-3 rounded-xl border border-[#f1ebe5] p-3"
    >
      <p className="text-sm">
        Cambia las cajas o piezas de cada línea (con 0 o «Quitar» sale del
        pedido) o agrega otro producto con el buscador de abajo. Lo que ya está
        en el pedido conserva su precio; un producto nuevo se cotiza al precio
        actual.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-[240px] flex-1">
          <SearchBox
            label="Buscar en el pedido"
            placeholder="Buscar en el pedido por nombre o SKU"
            value={lineQuery}
            onChange={setLineQuery}
          />
        </div>
        {lineNeedle && (
          <span className="text-xs text-[#907e84]">
            {visibleLines.length} de {edits.length} productos
          </span>
        )}
      </div>
      <TableWrap className="max-h-[28rem] overflow-y-auto rounded-xl border border-[#f1ebe5]">
        <DataTable>
          <thead className="sticky top-0 z-10">
            <tr>
              <Th>En el pedido</Th>
              <Th>Cantidad</Th>
              <Th>Precio</Th>
              <Th>Subtotal</Th>
              <Th>
                <span className="sr-only">Quitar</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {visibleLines.length === 0 && (
              <tr>
                <Td colSpan={5} className="text-center text-[#907e84]">
                  Ningún producto del pedido coincide
                </Td>
              </tr>
            )}
            {visibleLines.map(({ edit, index }) => {
              const detail = order.lines[index]
              const removed = isRemoved(edit)
              return (
                <tr key={edit.presentationId}>
                  <Td>
                    <span className={removed ? 'line-through' : undefined}>
                      {detail.productName}
                    </span>
                    <CellNote>
                      {detail.sku} · {detail.presentationName}
                    </CellNote>
                    {removed && (
                      <CellNote>Se quitará del pedido al guardar.</CellNote>
                    )}
                    {raisedShort(edit.productId) && !removed && (
                      <p role="alert" className="mt-1 text-xs text-[#a1372e]">
                        No hay suficiente existencia disponible para subir esta
                        cantidad.
                      </p>
                    )}
                  </Td>
                  <Td>
                    <FieldInput
                      inputMode="numeric"
                      aria-label={`Cantidad de ${detail.productName} (${detail.presentationName})`}
                      className="w-20"
                      value={edit.quantity}
                      onChange={(event) =>
                        typeEdit(
                          edit.presentationId,
                          edit.productId,
                          event.target.value,
                        )
                      }
                    />
                    {capped[edit.presentationId] !== undefined &&
                      edit.quantity === String(capped[edit.presentationId]) && (
                        <p
                          role="status"
                          className="mt-1 text-xs text-[#a1372e]"
                        >
                          Máximo {capped[edit.presentationId]}
                        </p>
                      )}
                  </Td>
                  <Td>{formatCents(pricing.existing[index].unitPriceCents)}</Td>
                  <Td>
                    {removed
                      ? '—'
                      : formatCents(pricing.existing[index].subtotalCents)}
                  </Td>
                  <Td>
                    {removed || isChanged(edit) ? (
                      <ActionButton
                        disabled={actions.pending}
                        onClick={() =>
                          setEdits((current) =>
                            restoreEdit(current, edit.presentationId),
                          )
                        }
                      >
                        Deshacer
                      </ActionButton>
                    ) : null}
                    {!removed && (
                      <ActionButton
                        disabled={actions.pending}
                        aria-label={`Quitar ${detail.productName} (${detail.presentationName})`}
                        onClick={() =>
                          setEdits((current) =>
                            removeEdit(current, edit.presentationId),
                          )
                        }
                      >
                        Quitar
                      </ActionButton>
                    )}
                  </Td>
                </tr>
              )
            })}
          </tbody>
        </DataTable>
      </TableWrap>
      <h3 className="mt-2 text-sm font-semibold">Agregar otro producto</h3>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-[240px] flex-1">
          <SearchBox
            label="Buscar producto para agregar"
            placeholder="Buscar en el catálogo por nombre, SKU o código"
            value={query}
            onChange={setQuery}
          />
        </div>
        {suppliers.length > 0 && (
          <SupplierSelect
            suppliers={suppliers}
            value={supplierId}
            onChange={setSupplierId}
          />
        )}
      </div>
      <TableWrap className="max-h-[22rem] overflow-y-auto rounded-xl border border-[#f1ebe5]">
        <DataTable>
          <thead className="sticky top-0 z-10">
            <tr>
              <Th>Producto</Th>
              <Th>Agregar otro producto</Th>
            </tr>
          </thead>
          <tbody>
            {visible.map((product) => {
              const options = [product.box, product.piece].flatMap((option) =>
                option ? [option] : [],
              )
              const shortage = options
                .map((option) => shortages.get(option.presentationId))
                .find(Boolean)
              const outOfStock = product.availableBase === 0
              return (
                <tr key={product.productId}>
                  <Td>
                    <strong className="font-semibold">
                      {product.productName}
                    </strong>
                    <CellNote>
                      {product.sku}
                      {product.supplierName && ` · ${product.supplierName}`}
                    </CellNote>
                    <CellNote>{productAvailabilityLabel(product)}</CellNote>
                    {expiredLabel(product) && (
                      <p className="mt-1 text-xs font-semibold text-[#a1372e]">
                        {expiredLabel(product)}
                      </p>
                    )}
                    {shortage && (
                      <p role="alert" className="mt-1 text-xs text-[#a1372e]">
                        {stockShortageMessage(shortage)}
                      </p>
                    )}
                  </Td>
                  <Td>
                    <span className="flex gap-2">
                      {quantityInput(
                        product.box,
                        'Cajas',
                        outOfStock,
                        product.productName,
                      )}
                      {quantityInput(
                        product.piece,
                        'Piezas',
                        outOfStock,
                        product.productName,
                      )}
                    </span>
                  </Td>
                </tr>
              )
            })}
            {visible.length === 0 && (
              <tr>
                <Td colSpan={2} className="text-center text-[#907e84]">
                  Sin productos que coincidan
                </Td>
              </tr>
            )}
          </tbody>
        </DataTable>
      </TableWrap>
      <p className="text-sm font-semibold">
        Total {formatCents(pricing.totalCents)}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <ActionButton
          tone="primary"
          disabled={
            actions.pending ||
            (lines.length === 0 && !edits.some(isChanged)) ||
            shortages.size > 0 ||
            edits.some((e) => !isRemoved(e) && raisedShort(e.productId))
          }
          onClick={() => save(false)}
        >
          {actions.pending ? 'Guardando…' : 'Guardar cambios'}
        </ActionButton>
        <ActionButton disabled={actions.pending} onClick={onCancel}>
          Descartar cambios
        </ActionButton>
      </div>
      {askingExpired && (
        <ExpiredSaleDialog
          items={expiredUse}
          title="¿Agregar producto vencido?"
          description="Lo vigente no alcanza. El pedido tomaría producto con la caducidad pasada:"
          confirmLabel="Guardar con vencido"
          onConfirm={() => save(true)}
          onClose={() => setAskingExpired(false)}
        />
      )}
    </section>
  )
}
