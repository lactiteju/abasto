/**
 * Endpoint bodies of the mobile API: parse the request with the shared
 * contract, call the existing store service, return the contract's shape.
 * Routes under `routes/api/mobile/v1/` only bind these to paths.
 */
import {
  appConfigSchema,
  branchesSchema,
  branchFieldsSchema,
  branchIdParamsSchema,
  branchPhotoMaxBytes,
  branchSchema,
  cartPreviewSchema,
  cartRequestSchema,
  catalogSchema,
  categoriesSchema,
  featuredSchema,
  deliveryQuoteRequestSchema,
  deviceTokenParamsSchema,
  deliveryQuoteSchema,
  incidentPhotoMaxBytes,
  incidentSchema,
  incidentsSchema,
  meSchema,
  okSchema,
  orderIdParamsSchema,
  orderSchema,
  ordersSchema,
  placeOrderRequestSchema,
  registerDeviceRequestSchema,
  registrationIdParamsSchema,
  registrationPhotoMaxBytes,
  registrationSchema,
  warehouseQuerySchema,
  warehousesSchema,
} from '@abasto/store-contracts'
import { getCustomerContact } from '#/modules/store/services/store-access'
import type { StoreOrder as ContractOrder } from '@abasto/store-contracts'
import {
  mobileHandler,
  parseWith,
  readJson,
} from '#/modules/store/server/mobile-api'
import { AppError } from '#/lib/errors'
import {
  createBranch,
  deleteBranch,
  listBranches,
  setBranchPhoto,
  updateBranch,
} from '#/modules/customers/services/branches'
import { clientKey, createRateLimiter } from '#/lib/rate-limit'
import type { RateLimiter } from '#/lib/rate-limit'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import { listStoreCategories } from '#/modules/catalog/services/categories'
import { listFeaturedProductIds } from '#/modules/store/services/featured'
import {
  createIncident,
  listMyIncidents,
} from '#/modules/incidents/services/incidents'
import type { IncidentView } from '#/modules/incidents/services/incidents'
import {
  getRegistrationStatus,
  listRegistrationWarehouses,
  submitRegistration,
} from '#/modules/registrations/services/registrations'
import type { RegistrationView } from '#/modules/registrations/services/registrations'
import { measureDelivery } from '#/modules/deliveries/services/deliveries'
import { readDeliveryEnabled } from '#/modules/deliveries/services/delivery-settings'
import { db } from '#/db'
import {
  registerDevice,
  unregisterDevice,
} from '#/modules/notifications/services/devices'
import { listBuyAgain } from '#/modules/store/services/buy-again'
import {
  cancelMyOrder,
  getStoreCatalog,
  listMyOrders,
  listStoreWarehouses,
  placeStoreDeliveryOrder,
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
    pickedUpAt: order.pickedUpAt?.toISOString() ?? null,
    delivery: order.delivery && {
      ...order.delivery,
      cancelableUntil: order.delivery.cancelableUntil.toISOString(),
      assignedAt: order.delivery.assignedAt?.toISOString() ?? null,
      onTheWayAt: order.delivery.onTheWayAt?.toISOString() ?? null,
      deliveredAt: order.delivery.deliveredAt?.toISOString() ?? null,
    },
  })

const warehouseIdOf = (request: Request) =>
  parseWith(warehouseQuerySchema, {
    warehouseId: new URL(request.url).searchParams.get('warehouseId') ?? '',
  }).warehouseId

export const getConfig = mobileHandler(
  async () =>
    appConfigSchema.parse({
      minAppVersion,
      features: {
        delivery: await readDeliveryEnabled(),
        selfRegistration: true,
        incidents: true,
        riderApp: true,
      },
    }),
  { public: true },
)

export const getMe = mobileHandler(async ({ customer }) =>
  meSchema.parse({
    customerId: customer.customerId,
    customerName: customer.customerName,
    ...(await getCustomerContact(customer.customerId)),
  }),
)

export const getWarehouses = mobileHandler(async () =>
  warehousesSchema.parse(await listStoreWarehouses()),
)

export const getCatalog = mobileHandler(async ({ request }) =>
  catalogSchema.parse(await getStoreCatalog(warehouseIdOf(request))),
)

export const getCategories = mobileHandler(async () =>
  categoriesSchema.parse(await listStoreCategories()),
)

export const getFeatured = mobileHandler(async ({ request }) =>
  featuredSchema.parse(await listFeaturedProductIds(warehouseIdOf(request))),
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

export const postOrder = mobileHandler(async ({ customer, request }) => {
  const { fulfillment, delivery, ...cart } = parseWith(
    placeOrderRequestSchema,
    await readJson(request),
  )
  if (fulfillment === 'delivery' && delivery) {
    return toContractOrder(
      await placeStoreDeliveryOrder(customer, {
        ...cart,
        delivery: {
          address: delivery.address,
          references: delivery.references,
          phone: delivery.phone,
          latitude: delivery.lat,
          longitude: delivery.lng,
          cashTenderedCents: delivery.cashTenderedCents,
        },
      }),
    )
  }
  return toContractOrder(await placeStoreOrder(customer, cart))
})

/** Distance and fee for a point; refuses (409) while delivery is off or not set up. */
export const postDeliveryQuote = mobileHandler(async ({ request }) => {
  const input = parseWith(deliveryQuoteRequestSchema, await readJson(request))
  const measure = await measureDelivery(db, input.warehouseId, {
    latitude: input.lat,
    longitude: input.lng,
  })
  return deliveryQuoteSchema.parse({
    ...measure,
    inRange: measure.feeCents !== null,
  })
})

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

/**
 * Reads a multipart body with a `photo` image under the size cap, counting the
 * real stream (a lying or missing Content-Length cannot get past it).
 */
async function readPhotoForm(
  request: Request,
  maxBytes: number,
  missingPhoto: string,
) {
  const tooBig = new AppError('invalid', 'La foto debe pesar 5 MB o menos.')
  const limit = maxBytes + photoEnvelopeBytes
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
    throw new AppError('invalid', missingPhoto)
  }
  if (photo.size > maxBytes) throw tooBig
  const text = (name: string) => {
    const value = form.get(name)
    return typeof value === 'string' ? value : ''
  }
  return { text, photo: new Uint8Array(await photo.arrayBuffer()) }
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
      const { text, photo } = await readPhotoForm(
        request,
        registrationPhotoMaxBytes,
        'Agrega la foto de la fachada.',
      )
      return toContractRegistration(
        await submitRegistration(
          {
            businessName: text('businessName'),
            contactName: text('contactName'),
            phone: text('phone'),
            email: text('email'),
            address: text('address'),
            warehouseId: text('warehouseId'),
            pushToken: text('pushToken') || undefined,
            pushPlatform: text('pushPlatform') || undefined,
          },
          photo,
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

const toContractIncident = (view: IncidentView) =>
  incidentSchema.parse({
    ...view,
    createdAt: view.createdAt.toISOString(),
    resolvedAt: view.resolvedAt?.toISOString() ?? null,
  })

// 10 incidents per 15 minutes per customer (per server instance).
const newIncidentLimiter = () => createRateLimiter(10, 15 * 60 * 1000)

/** Multipart: the contract's incident fields plus a `photo` image file. */
export const incidentPoster = (
  orderId: string,
  storage?: ObjectStorage,
  limiter: RateLimiter = sharedIncidentLimiter,
) =>
  mobileHandler(async ({ customer, request }) => {
    if (!limiter(customer.customerId)) {
      throw new AppError(
        'rate_limited',
        'Demasiados intentos. Prueba de nuevo más tarde.',
      )
    }
    const { text, photo } = await readPhotoForm(
      request,
      incidentPhotoMaxBytes,
      'Agrega la foto de la incidencia.',
    )
    return toContractIncident(
      await createIncident(
        customer,
        parseWith(orderIdParamsSchema, { orderId }).orderId,
        {
          lineId: text('lineId'),
          type: text('type'),
          quantity: text('quantity'),
          description: text('description'),
        },
        photo,
        storage,
      ),
    )
  })

const sharedIncidentLimiter = newIncidentLimiter()

export const postIncident = (request: Request, orderId: string) =>
  incidentPoster(orderId)(request)

export const getIncidents = mobileHandler(async ({ customer }) =>
  incidentsSchema.parse(
    (await listMyIncidents(customer)).map(toContractIncident),
  ),
)

export const postDevice = mobileHandler(async ({ customer, request }) => {
  await registerDevice(
    customer,
    parseWith(registerDeviceRequestSchema, await readJson(request)),
  )
  return okSchema.parse({ ok: true })
})

export const deleteDevice = (request: Request, token: string) =>
  mobileHandler(async ({ customer }) => {
    await unregisterDevice(
      customer,
      parseWith(deviceTokenParamsSchema, { token }).token,
    )
    return okSchema.parse({ ok: true })
  })(request)

export const getBranches = mobileHandler(async ({ customer }) =>
  branchesSchema.parse(await listBranches(customer.customerId)),
)

export const postBranch = mobileHandler(async ({ customer, request }) =>
  branchSchema.parse(
    await createBranch(
      customer.customerId,
      parseWith(branchFieldsSchema, await readJson(request)),
    ),
  ),
)

const branchIdOf = (branchId: string) =>
  parseWith(branchIdParamsSchema, { branchId }).branchId

export const postBranchUpdate = (request: Request, branchId: string) =>
  mobileHandler(async ({ customer }) =>
    branchSchema.parse(
      await updateBranch(
        customer.customerId,
        branchIdOf(branchId),
        parseWith(branchFieldsSchema, await readJson(request)),
      ),
    ),
  )(request)

export const deleteBranchEndpoint = (request: Request, branchId: string) =>
  mobileHandler(async ({ customer }) => {
    await deleteBranch(customer.customerId, branchIdOf(branchId))
    return okSchema.parse({ ok: true })
  })(request)

/** Multipart: a `photo` image file of the branch's exterior. */
export const branchPhotoPoster = (branchId: string, storage?: ObjectStorage) =>
  mobileHandler(async ({ customer, request }) => {
    const { photo } = await readPhotoForm(
      request,
      branchPhotoMaxBytes,
      'Agrega la foto exterior.',
    )
    return branchSchema.parse(
      await setBranchPhoto(
        customer.customerId,
        branchIdOf(branchId),
        photo,
        storage,
      ),
    )
  })

export const postBranchPhoto = (request: Request, branchId: string) =>
  branchPhotoPoster(branchId)(request)
