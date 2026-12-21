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
  registrationIdParamsSchema,
  registrationPhotoMaxBytes,
  registrationSchema,
  warehouseQuerySchema,
  warehousesSchema,
} from '@abasto/store-contracts'
import type { StoreOrder as ContractOrder } from '@abasto/store-contracts'
import {
  mobileHandler,
  parseWith,
  readJson,
} from '#/modules/store/server/mobile-api'
import { AppError } from '#/lib/errors'
import { clientKey, createRateLimiter } from '#/lib/rate-limit'
import type { RateLimiter } from '#/lib/rate-limit'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import {
  getRegistrationStatus,
  listRegistrationWarehouses,
  submitRegistration,
} from '#/modules/registrations/services/registrations'
import type { RegistrationView } from '#/modules/registrations/services/registrations'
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
      features: { delivery: false, selfRegistration: true, incidents: false },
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

const toContractRegistration = (view: RegistrationView) =>
  registrationSchema.parse({
    ...view,
    createdAt: view.createdAt.toISOString(),
    reviewedAt: view.reviewedAt?.toISOString() ?? null,
  })

export const getRegistrationWarehouses = mobileHandler(
  async () => warehousesSchema.parse(await listRegistrationWarehouses()),
  { public: true },
)

const photoEnvelopeBytes = 64 * 1024

/** Rebuilds the request with a body that errors once it passes `limit` bytes. */
function limitedRequest(request: Request, limit: number): Request {
  let seen = 0
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      seen += chunk.byteLength
      if (seen > limit) controller.error(new Error('body too large'))
      else controller.enqueue(chunk)
    },
  })
  return new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: request.body?.pipeThrough(counter) ?? null,
    duplex: 'half',
  } as RequestInit)
}

// 5 registrations per 15 minutes per IP (per server instance).
const newRegistrationLimiter = () => createRateLimiter(5, 15 * 60 * 1000)

/** Multipart: the contract's text fields plus a `photo` image file. */
export const registrationPoster = (
  storage?: ObjectStorage,
  limiter: RateLimiter = newRegistrationLimiter(),
) =>
  mobileHandler(
    async ({ request }) => {
      if (!limiter(clientKey(request))) {
        throw new AppError(
          'rate_limited',
          'Demasiados intentos. Prueba de nuevo más tarde.',
        )
      }
      const tooBig = new AppError('invalid', 'La foto debe pesar 5 MB o menos.')
      const limit = registrationPhotoMaxBytes + photoEnvelopeBytes
      const declared = Number(request.headers.get('content-length') ?? 0)
      if (declared > limit) throw tooBig
      let overflowed = false
      const bounded = limitedRequest(request, limit)
      const form = await bounded.formData().catch((error: unknown) => {
        overflowed = error instanceof Error && /too large/.test(error.message)
        return null
      })
      if (overflowed) throw tooBig
      const photo = form?.get('photo')
      if (!form || !(photo instanceof File)) {
        throw new AppError('invalid', 'Agrega la foto de la fachada.')
      }
      if (photo.size > registrationPhotoMaxBytes) throw tooBig
      const text = (name: string) => {
        const value = form.get(name)
        return typeof value === 'string' ? value : ''
      }
      return toContractRegistration(
        await submitRegistration(
          {
            businessName: text('businessName'),
            contactName: text('contactName'),
            phone: text('phone'),
            email: text('email'),
            address: text('address'),
            warehouseId: text('warehouseId'),
          },
          new Uint8Array(await photo.arrayBuffer()),
          storage,
        ),
      )
    },
    { public: true },
  )

export const postRegistration = registrationPoster()

export const getRegistration = (request: Request, registrationId: string) =>
  mobileHandler(
    async () =>
      toContractRegistration(
        await getRegistrationStatus(
          parseWith(registrationIdParamsSchema, { registrationId })
            .registrationId,
        ),
      ),
    { public: true },
  )(request)
