/**
 * Endpoint bodies of the mobile API: parse the request with the shared
 * contract, call the existing store service, return the contract's shape.
 * Routes under `routes/api/mobile/v1/` only bind these to paths.
 */
import {
  appConfigSchema,
  cartPreviewSchema,
  cartRequestSchema,
  catalogSchema,
  meSchema,
  orderIdParamsSchema,
  orderSchema,
  ordersSchema,
  placeOrderRequestSchema,
  warehouseQuerySchema,
  warehousesSchema,
} from '@abasto/store-contracts'
import type { StoreOrder as ContractOrder } from '@abasto/store-contracts'
import {
  mobileHandler,
  parseWith,
  readJson,
} from '#/modules/store/server/mobile-api'
import { listBuyAgain } from '#/modules/store/services/buy-again'
import {
  cancelMyOrder,
  getStoreCatalog,
  listMyOrders,
  listStoreWarehouses,
  placeStoreOrder,
  previewStoreCart,
} from '#/modules/store/services/storefront'
import type { StoreOrder } from '#/modules/store/services/storefront'

const minAppVersion = '1.0.0'

const toContractOrder = (order: StoreOrder): ContractOrder =>
  orderSchema.parse({
    ...order,
    createdAt: order.createdAt.toISOString(),
    expiresAt: order.expiresAt.toISOString(),
  })

const warehouseIdOf = (request: Request) =>
  parseWith(warehouseQuerySchema, {
    warehouseId: new URL(request.url).searchParams.get('warehouseId') ?? '',
  }).warehouseId

export const getConfig = mobileHandler(
  async () =>
    appConfigSchema.parse({
      minAppVersion,
      features: { delivery: false, selfRegistration: false, incidents: false },
    }),
  { public: true },
)

export const getMe = mobileHandler(async ({ customer }) =>
  meSchema.parse({
    customerId: customer.customerId,
    customerName: customer.customerName,
  }),
)

export const getWarehouses = mobileHandler(async () =>
  warehousesSchema.parse(await listStoreWarehouses()),
)

export const getCatalog = mobileHandler(async ({ request }) =>
  catalogSchema.parse(await getStoreCatalog(warehouseIdOf(request))),
)

export const getBuyAgain = mobileHandler(async ({ customer, request }) =>
  catalogSchema.parse(await listBuyAgain(customer, warehouseIdOf(request))),
)

export const postCartPreview = mobileHandler(async ({ customer, request }) =>
  cartPreviewSchema.parse(
    await previewStoreCart(
      customer,
      parseWith(cartRequestSchema, await readJson(request)),
    ),
  ),
)

export const postOrder = mobileHandler(async ({ customer, request }) =>
  toContractOrder(
    await placeStoreOrder(
      customer,
      parseWith(placeOrderRequestSchema, await readJson(request)),
    ),
  ),
)

export const getOrders = mobileHandler(async ({ customer }) =>
  ordersSchema.parse((await listMyOrders(customer)).map(toContractOrder)),
)

export const postCancelOrder = (request: Request, orderId: string) =>
  mobileHandler(async ({ customer }) =>
    toContractOrder(
      await cancelMyOrder(
        customer,
        parseWith(orderIdParamsSchema, { orderId }).orderId,
      ),
    ),
  )(request)
