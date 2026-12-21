/**
 * Endpoint bodies of the rider mobile API (`/api/mobile/v1/rider/*`): parse
 * with the shared contract, call the outing services, answer with the
 * contract's shape. Routes under `routes/api/mobile/v1/` only bind paths.
 */
import {
  riderCreateSaleRequestSchema,
  riderCustomersSchema,
  riderLoadSchema,
  riderSaleSchema,
  riderSalesSchema,
  riderLocationBatchSchema,
  riderLocationResultSchema,
  riderMarkStopRequestSchema,
  riderMarkStopResultSchema,
  riderMeSchema,
  riderPointParamsSchema,
  riderStopParamsSchema,
  riderTodaySchema,
  riderVisitPointRequestSchema,
  riderVisitPointResultSchema,
} from '@abasto/store-contracts'
import { AppError } from '#/lib/errors'
import { createRateLimiter } from '#/lib/rate-limit'
import type { RateLimiter } from '#/lib/rate-limit'
import {
  parseWith,
  readJson,
  riderHandler,
} from '#/modules/store/server/mobile-api'
import {
  failStopAsRider,
  getRiderToday,
  markStopAsRider,
  recordRiderLocations,
  visitRoutePoint,
} from '#/modules/riders/services/rider-outing'
import {
  createRiderSale,
  getRiderLoad,
  listRiderCustomers,
  listRiderSales,
} from '#/modules/riders/services/rider-sales'
import type { SaleView } from '#/modules/riders/services/rider-sales'
import type { RiderToday } from '#/modules/riders/services/rider-outing'

const iso = (date: Date | null) => date?.toISOString() ?? null
const dateOf = (value: string | null | undefined) =>
  value ? new Date(value) : null

const tooMany = () =>
  new AppError(
    'rate_limited',
    'Demasiados envíos. Intenta de nuevo en un momento.',
  )

// Per rider and per server instance: a phone batches, so these are generous.
const newMarkLimiter = () => createRateLimiter(120, 60_000)
const newLocationLimiter = () => createRateLimiter(30, 60_000)

const toContractToday = (today: RiderToday) =>
  riderTodaySchema.parse({
    date: today.date,
    serverTime: today.serverTime.toISOString(),
    active: today.active,
    route: today.route && {
      ...today.route,
      startedAt: today.route.startedAt.toISOString(),
      route: today.route.route && {
        ...today.route.route,
        points: today.route.route.points.map((point) => ({
          ...point,
          visitedAt: iso(point.visitedAt),
        })),
      },
    },
    runs: today.runs.map((run) => ({
      ...run,
      stops: run.stops.map((stop) => ({
        ...stop,
        markedAt: iso(stop.markedAt),
      })),
    })),
  })

export const getRiderMe = riderHandler(async ({ rider }) =>
  riderMeSchema.parse({
    riderId: rider.riderId,
    riderName: rider.riderName,
    warehouseId: rider.warehouseId,
    warehouseName: rider.warehouseName,
  }),
)

export const getRiderTodayEndpoint = riderHandler(async ({ rider }) =>
  toContractToday(await getRiderToday(rider)),
)

export const stopMarker =
  (limiter: RateLimiter = newMarkLimiter()) =>
  (request: Request, stopId: string) =>
    riderHandler(async ({ rider, request: req }) => {
      if (!limiter(rider.riderId)) throw tooMany()
      const params = parseWith(riderStopParamsSchema, { stopId })
      const body = parseWith(riderMarkStopRequestSchema, await readJson(req))
      const result =
        body.status === 'Entregado'
          ? await markStopAsRider(rider, {
              stopId: params.stopId,
              markId: body.markId,
              cashReportedCents: body.cashReportedCents ?? null,
              markedAt: dateOf(body.markedAt),
            })
          : await failStopAsRider(rider, {
              stopId: params.stopId,
              markId: body.markId,
              reason: body.reason,
              note: body.note ?? null,
              markedAt: dateOf(body.markedAt),
            })
      return riderMarkStopResultSchema.parse({
        stopId: result.stopId,
        status: result.status,
        settled: result.settled,
        replayed: result.replayed,
      })
    })(request)

export const postRiderStopMark = stopMarker()

export const pointVisitor =
  (limiter: RateLimiter = newMarkLimiter()) =>
  (request: Request, pointId: string) =>
    riderHandler(async ({ rider, request: req }) => {
      if (!limiter(rider.riderId)) throw tooMany()
      const params = parseWith(riderPointParamsSchema, { pointId })
      const body = parseWith(riderVisitPointRequestSchema, await readJson(req))
      const result = await visitRoutePoint(rider, {
        pointId: params.pointId,
        markId: body.markId,
        visitedAt: dateOf(body.visitedAt),
      })
      return riderVisitPointResultSchema.parse({
        pointId: result.pointId,
        visitedAt: result.visitedAt.toISOString(),
        replayed: result.replayed,
      })
    })(request)

export const postRiderPointVisit = pointVisitor()

export const locationPoster = (limiter: RateLimiter = newLocationLimiter()) =>
  riderHandler(async ({ rider, request }) => {
    if (!limiter(rider.riderId)) throw tooMany()
    const body = parseWith(riderLocationBatchSchema, await readJson(request))
    return riderLocationResultSchema.parse(
      await recordRiderLocations(
        rider,
        body.locations.map((fix) => ({
          latitude: fix.latitude,
          longitude: fix.longitude,
          accuracy: fix.accuracy ?? null,
          recordedAt: new Date(fix.recordedAt),
        })),
      ),
    )
  })

export const postRiderLocation = locationPoster()

const toContractSale = (sale: SaleView, replayed?: boolean) =>
  riderSaleSchema.parse({
    ...sale,
    soldAt: sale.soldAt.toISOString(),
    ...(replayed === undefined ? {} : { replayed }),
  })

export const getRiderLoadEndpoint = riderHandler(async ({ rider }) =>
  riderLoadSchema.parse(await getRiderLoad(rider)),
)

export const getRiderCustomersEndpoint = riderHandler(
  async ({ rider, request }) =>
    riderCustomersSchema.parse(
      await listRiderCustomers(
        rider,
        (new URL(request.url).searchParams.get('q') ?? '').slice(0, 80),
      ),
    ),
)

export const getRiderSalesEndpoint = riderHandler(async ({ rider }) => {
  const { totalCents, sales } = await listRiderSales(rider)
  return riderSalesSchema.parse({
    totalCents,
    sales: sales.map((sale) => toContractSale(sale)),
  })
})

const newSaleLimiter = () => createRateLimiter(60, 60_000)

export const saleCreator = (limiter: RateLimiter = newSaleLimiter()) =>
  riderHandler(async ({ rider, request }) => {
    if (!limiter(rider.riderId)) throw tooMany()
    const body = parseWith(riderCreateSaleRequestSchema, await readJson(request))
    const sale = await createRiderSale(rider, {
      saleId: body.saleId,
      customerId: body.customerId ?? null,
      lines: body.lines,
      cashReceivedCents: body.cashReceivedCents,
      soldAt: dateOf(body.soldAt),
    })
    return toContractSale(sale, sale.replayed)
  })

export const postRiderSale = saleCreator()
