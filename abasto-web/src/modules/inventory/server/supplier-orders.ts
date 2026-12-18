import { createServerFn } from '@tanstack/react-start'
import { parseInput } from '#/lib/boundary'
import { runWithActor } from '#/lib/server-actor'
import {
  folioPreviewInput,
  orderIdInput,
  pendingsInput,
  receiveOrderInput,
  returnInput,
  scrapInput,
  supplierOrdersInput,
} from '#/modules/inventory/lib/inventory-inputs'
import {
  editSupplierOrderInput,
  supplierOrderInput,
} from '#/modules/inventory/lib/supplier-order-inputs'
import {
  cancelSupplierOrder,
  createSupplierOrder,
  editSupplierOrder,
  getSupplierOrder,
  listSupplierOrders,
  previewSupplierFolio,
  receiveSupplierOrder,
} from '#/modules/inventory/services/supplier-orders'
import {
  listSupplierPendings,
  returnPendings,
  scrapPendings,
} from '#/modules/inventory/services/supplier-pendings'

export const createSupplierOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      createSupplierOrder(actor, parseInput(supplierOrderInput, data)),
    ),
  )

/** Rewrites the lines of an order still in «Pedido»; it keeps its folio. */
export const editSupplierOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      editSupplierOrder(actor, parseInput(editSupplierOrderInput, data)),
    ),
  )

/** Next folio of a supplier, shown before the order is saved. */
export const supplierFolioPreviewFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => {
      const input = parseInput(folioPreviewInput, data)
      return previewSupplierFolio(actor, input.supplierId, input.warehouseId)
    }),
  )

export const cancelSupplierOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      cancelSupplierOrder(actor, parseInput(orderIdInput, data).purchaseId),
    ),
  )

export const receiveSupplierOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      receiveSupplierOrder(actor, parseInput(receiveOrderInput, data)),
    ),
  )

export const supplierOrdersFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      listSupplierOrders(actor, parseInput(supplierOrdersInput, data)),
    ),
  )

export const supplierOrderFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      getSupplierOrder(actor, parseInput(orderIdInput, data).purchaseId),
    ),
  )

export const supplierPendingsFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => {
      const { supplierId, warehouseId } = parseInput(pendingsInput, data)
      return listSupplierPendings(actor, supplierId, warehouseId)
    }),
  )

export const returnPendingsFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) =>
      returnPendings(actor, parseInput(returnInput, data)),
    ),
  )

export const scrapPendingsFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(({ data }) =>
    runWithActor((actor) => scrapPendings(actor, parseInput(scrapInput, data))),
  )
