/**
 * Delivery plan of a warehouse for one day: which rider takes which delivery
 * orders and in what order. A draft is proposed automatically (see
 * `assignStops`), adjusted by hand, and confirmed once.
 *
 * Stock and cash: the delivery orders already hold their stock (Reservado) and
 * keep their own money flow (`markDelivered` charges the drawer and moves the
 * stock). Confirming therefore never copies the order lines into a rider
 * assignment; the assignment exists only when staff add an optional extra load
 * to sell on the way, which holds extra stock through the normal assign path.
 */
import { and, asc, eq, inArray } from 'drizzle-orm'
import { db } from '#/db'
import { isUniqueViolation } from '#/db/errors'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { customers } from '#/modules/customers/db/schema'
import {
  deliveryPlanRuns,
  deliveryPlanStops,
  deliveryPlans,
  orderDeliveries,
} from '#/modules/deliveries/db/schema'
import type {
  DeliveryPlanStatus,
  PlanStopStatus,
  StopResolution,
} from '#/modules/deliveries/db/schema'
import { assignStops } from '#/modules/deliveries/lib/plan-assignment'
import type { PlanStop } from '#/modules/deliveries/lib/plan-assignment'
import { requireDeliveryEnabled } from '#/modules/deliveries/services/delivery-settings'
import type { Tx } from '#/modules/inventory/services/stock-ledger'
import { orders } from '#/modules/orders/db/schema'
import { now } from '#/modules/orders/services/clock'
import { riderAssignments, riders } from '#/modules/riders/db/schema'
import { isUuid } from '#/modules/riders/lib/quantities'
import {
  assignRiderInTx,
  validateAssignLines,
} from '#/modules/riders/services/assignments'
import type { AssignLineInput } from '#/modules/riders/services/assignments'
import { routes } from '#/modules/routes/db/schema'
import { nextRouteColor } from '#/modules/routes/lib/route-colors'
import { withRouting } from '#/modules/routes/services/route-planning'
import { createOsrmProvider } from '#/modules/routes/services/routing'
import type {
  RoutePath,
  RoutingProvider,
} from '#/modules/routes/services/routing'
import { warehouses } from '#/modules/warehouses/db/schema'

type Point = { latitude: number; longitude: number }

export type PlanStopView = {
  id: string
  orderId: string
  position: number
  status: PlanStopStatus
  reason: string | null
  cashReportedCents: number | null
  markedAt: Date | null
  /** How a not-delivered stop ended (rescheduled or cancelled). */
  resolution: StopResolution | null
  /** Delivered stop whose cash and stock are posted; false while the drawer was closed. */
  settledAt: Date | null
  customerName: string
  address: string
  latitude: number
  longitude: number
  totalCents: number
  /** What the customer says they will pay with; null when not given. */
  cashTenderedCents: number | null
}

export type PlanRunView = {
  id: string
  riderId: string
  riderName: string
  color: string
  riderAssignmentId: string | null
  geometry: RoutePath['geometry'] | null
  distanceKm: number | null
  durationMin: number | null
  computedAt: Date | null
  stops: PlanStopView[]
}

export type PlanView = {
  id: string
  warehouseId: string
  deliveryDate: string
  status: DeliveryPlanStatus
  confirmedAt: Date | null
  runs: PlanRunView[]
}

/** A pending delivery order of the day that no run of the plan holds. */
export type UnplannedOrderView = {
  orderId: string
  customerName: string
  address: string
  latitude: number
  longitude: number
  totalCents: number
  cashTenderedCents: number | null
}

export type DeliveryPlanData = {
  plan: PlanView | null
  /** Pendiente delivery orders of that day that no run of the plan holds. */
  unplanned: number
  unplannedOrders: UnplannedOrderView[]
}

const planNotFound = () =>
  new AppError('not_found', 'No encontramos ese plan de entregas.')
export const notDraft = () =>
  new AppError('conflict', 'Este plan ya está confirmado y no se puede editar.')

export const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

/** Warehouse coordinates, or a clear error when it has none. */
export async function warehouseStart(
  executor: Pick<typeof db, 'select'>,
  id: string,
) {
  const warehouse = (
    await executor.select().from(warehouses).where(eq(warehouses.id, id))
  ).at(0)
  if (!warehouse) throw new AppError('not_found', 'No encontramos ese almacén.')
  if (warehouse.latitude === null || warehouse.longitude === null) {
    throw new AppError(
      'invalid',
      'Define la ubicación del almacén antes de planear entregas.',
    )
  }
  return { latitude: warehouse.latitude, longitude: warehouse.longitude }
}

/** The plan with its runs and stops. */
export async function readPlan(
  executor: Pick<typeof db, 'select'>,
  planId: string,
): Promise<PlanView> {
  const plan = (
    await executor
      .select()
      .from(deliveryPlans)
      .where(eq(deliveryPlans.id, planId))
  ).at(0)
  if (!plan) throw planNotFound()
  const runs = await executor
    .select({ run: deliveryPlanRuns, riderName: riders.name })
    .from(deliveryPlanRuns)
    .innerJoin(riders, eq(riders.id, deliveryPlanRuns.riderId))
    .where(eq(deliveryPlanRuns.planId, planId))
    .orderBy(asc(riders.name), asc(deliveryPlanRuns.id))
  const stops = runs.length
    ? await executor
        .select({
          stop: deliveryPlanStops,
          customerName: customers.name,
          address: orderDeliveries.address,
          latitude: orderDeliveries.latitude,
          longitude: orderDeliveries.longitude,
          totalCents: orders.totalCents,
          cashTenderedCents: orderDeliveries.cashTenderedCents,
        })
        .from(deliveryPlanStops)
        .innerJoin(
          orderDeliveries,
          eq(orderDeliveries.orderId, deliveryPlanStops.orderId),
        )
        .innerJoin(orders, eq(orders.id, deliveryPlanStops.orderId))
        .innerJoin(customers, eq(customers.id, orders.customerId))
        .where(
          inArray(
            deliveryPlanStops.runId,
            runs.map(({ run }) => run.id),
          ),
        )
        .orderBy(asc(deliveryPlanStops.position))
    : []
  return {
    id: plan.id,
    warehouseId: plan.warehouseId,
    deliveryDate: plan.deliveryDate,
    status: plan.status,
    confirmedAt: plan.confirmedAt,
    runs: runs.map(({ run, riderName }) => ({
      id: run.id,
      riderId: run.riderId,
      riderName,
      color: run.color,
      riderAssignmentId: run.riderAssignmentId,
      geometry: run.geometry,
      distanceKm: run.distanceKm,
      durationMin: run.durationMin,
      computedAt: run.computedAt,
      stops: stops
        .filter((row) => row.stop.runId === run.id)
        .map(({ stop, ...rest }) => ({
          id: stop.id,
          orderId: stop.orderId,
          position: stop.position,
          status: stop.status,
          reason: stop.reason,
          cashReportedCents: stop.cashReportedCents,
          markedAt: stop.markedAt,
          resolution: stop.resolution,
          settledAt: stop.settledAt,
          ...rest,
        })),
    })),
  }
}

/** Pendiente, still-reserved delivery orders of a warehouse for a day. */
async function pendingOrders(
  executor: Pick<typeof db, 'select'>,
  warehouseId: string,
  date: string,
) {
  return executor
    .select({
      orderId: orderDeliveries.orderId,
      latitude: orderDeliveries.latitude,
      longitude: orderDeliveries.longitude,
    })
    .from(orderDeliveries)
    .innerJoin(orders, eq(orders.id, orderDeliveries.orderId))
    .where(
      and(
        eq(orderDeliveries.warehouseId, warehouseId),
        eq(orderDeliveries.deliveryDate, date),
        eq(orderDeliveries.status, 'Pendiente'),
        eq(orders.status, 'Reservado'),
      ),
    )
    .orderBy(asc(orders.createdAt), asc(orders.id))
}

/** The plan of a day (null when none yet) and how many orders it still misses. */
export async function getDeliveryPlan(
  actor: Actor,
  input: { warehouseId: string; date: string },
): Promise<DeliveryPlanData> {
  if (!isUuid(input.warehouseId)) {
    throw new AppError('not_found', 'No encontramos ese almacén.')
  }
  authorize(actor, 'warehouse.operate', input.warehouseId)
  if (!isDate(input.date)) throw new AppError('invalid', 'Elige una fecha.')
  await requireDeliveryEnabled()
  const found = (
    await db
      .select({ id: deliveryPlans.id })
      .from(deliveryPlans)
      .where(
        and(
          eq(deliveryPlans.warehouseId, input.warehouseId),
          eq(deliveryPlans.deliveryDate, input.date),
        ),
      )
  ).at(0)
  const plan = found ? await readPlan(db, found.id) : null
  const planned = new Set(
    plan?.runs.flatMap((run) => run.stops.map((stop) => stop.orderId)),
  )
  const pending = await db
    .select({
      orderId: orderDeliveries.orderId,
      customerName: customers.name,
      address: orderDeliveries.address,
      latitude: orderDeliveries.latitude,
      longitude: orderDeliveries.longitude,
      totalCents: orders.totalCents,
      cashTenderedCents: orderDeliveries.cashTenderedCents,
    })
    .from(orderDeliveries)
    .innerJoin(orders, eq(orders.id, orderDeliveries.orderId))
    .innerJoin(customers, eq(customers.id, orders.customerId))
    .where(
      and(
        eq(orderDeliveries.warehouseId, input.warehouseId),
        eq(orderDeliveries.deliveryDate, input.date),
        eq(orderDeliveries.status, 'Pendiente'),
        eq(orders.status, 'Reservado'),
      ),
    )
    .orderBy(asc(orders.createdAt), asc(orders.id))
  const unplannedOrders = pending.filter((row) => !planned.has(row.orderId))
  return { plan, unplanned: unplannedOrders.length, unplannedOrders }
}

type OrderedPath = { order: number[]; path: RoutePath | null }

/** Fastest round trip through the stops; no stops means no path. */
async function optimizeStops(
  provider: RoutingProvider,
  start: Point,
  points: Point[],
): Promise<OrderedPath> {
  if (!points.length) return { order: [], path: null }
  const result = await withRouting(() => provider.optimize(start, points))
  const seen = new Set(result.order)
  if (
    result.order.length !== points.length ||
    seen.size !== points.length ||
    result.order.some((i) => !Number.isInteger(i) || !points[i])
  ) {
    throw new AppError(
      'conflict',
      'No se pudo calcular una ruta con esos puntos.',
    )
  }
  return { order: result.order, path: result }
}

/** Fixed order round trip through the stops; no stops means no path. */
async function followStops(
  provider: RoutingProvider,
  start: Point,
  points: Point[],
): Promise<OrderedPath> {
  if (!points.length) return { order: [], path: null }
  const path = await withRouting(() => provider.follow(start, points))
  return { order: points.map((_, i) => i), path }
}

export const pathColumns = (path: RoutePath | null) => ({
  geometry: path?.geometry ?? null,
  distanceKm: path?.distanceKm ?? null,
  durationMin: path?.durationMin ?? null,
  computedAt: path ? now() : null,
})

/** Normal-form check shared by the draft edits: the plan, locked and still a draft. */
async function lockDraft(tx: Tx, actor: Actor, planId: string) {
  const plan = (
    await tx
      .select()
      .from(deliveryPlans)
      .where(eq(deliveryPlans.id, planId))
      .for('update')
  ).at(0)
  if (!plan) throw planNotFound()
  authorize(actor, 'warehouse.operate', plan.warehouseId)
  if (plan.status !== 'Borrador') throw notDraft()
  return plan
}

async function stopPoints(tx: Tx, stopIds: string[]) {
  if (!stopIds.length) return new Map<string, Point>()
  const rows = await tx
    .select({
      id: deliveryPlanStops.id,
      latitude: orderDeliveries.latitude,
      longitude: orderDeliveries.longitude,
    })
    .from(deliveryPlanStops)
    .innerJoin(
      orderDeliveries,
      eq(orderDeliveries.orderId, deliveryPlanStops.orderId),
    )
    .where(inArray(deliveryPlanStops.id, stopIds))
  return new Map(rows.map((row) => [row.id, row]))
}

/** Writes positions and the path of a run from the visiting order. */
async function writeRun(
  tx: Tx,
  runId: string,
  orderedStopIds: string[],
  path: RoutePath | null,
) {
  for (const [position, id] of orderedStopIds.entries()) {
    await tx
      .update(deliveryPlanStops)
      .set({ runId, position })
      .where(eq(deliveryPlanStops.id, id))
  }
  await tx
    .update(deliveryPlanRuns)
    .set(pathColumns(path))
    .where(eq(deliveryPlanRuns.id, runId))
}

/** Optimizes or follows the given order, then stores positions + path. */
export async function recomputeRun(
  tx: Tx,
  provider: RoutingProvider,
  start: Point,
  runId: string,
  stopIds: string[],
  mode: 'optimize' | 'follow',
) {
  const coordinates = await stopPoints(tx, stopIds)
  const points = stopIds.map((id) => coordinates.get(id)!)
  const solve = mode === 'optimize' ? optimizeStops : followStops
  const { order, path } = await solve(provider, start, points)
  await writeRun(
    tx,
    runId,
    order.map((i) => stopIds[i]),
    path,
  )
}

export type ProposeInput = {
  warehouseId: string
  date: string
  riderIds: ReadonlyArray<string>
}

/**
 * Builds (or rebuilds) the draft plan of a day: splits the warehouse's pending
 * delivery orders among the chosen riders and optimizes each rider's order.
 * A confirmed plan is never touched.
 */
export async function proposePlan(
  actor: Actor,
  input: ProposeInput,
  provider: RoutingProvider = createOsrmProvider(),
): Promise<PlanView> {
  if (!isUuid(input.warehouseId)) {
    throw new AppError('not_found', 'No encontramos ese almacén.')
  }
  authorize(actor, 'warehouse.operate', input.warehouseId)
  await requireDeliveryEnabled()
  if (!isDate(input.date)) throw new AppError('invalid', 'Elige una fecha.')
  const riderIds = [...new Set(input.riderIds)]
  if (!riderIds.length) {
    throw new AppError('invalid', 'Elige al menos un repartidor.')
  }
  if (riderIds.some((id) => !isUuid(id))) {
    throw new AppError('not_found', 'No encontramos a ese repartidor.')
  }
  const { warehouseId, date } = input
  const start = await warehouseStart(db, warehouseId)
  const chosen = await db
    .select()
    .from(riders)
    .where(inArray(riders.id, riderIds))
  if (
    chosen.length !== riderIds.length ||
    chosen.some((rider) => rider.warehouseId !== warehouseId)
  ) {
    throw new AppError('not_found', 'No encontramos a ese repartidor.')
  }
  const inactive = chosen.find((rider) => !rider.active)
  if (inactive) {
    throw new AppError('conflict', `${inactive.name} está inactivo.`)
  }
  const existing = (
    await db
      .select()
      .from(deliveryPlans)
      .where(
        and(
          eq(deliveryPlans.warehouseId, warehouseId),
          eq(deliveryPlans.deliveryDate, date),
        ),
      )
  ).at(0)
  if (existing && existing.status !== 'Borrador') throw notDraft()
  const pending = await pendingOrders(db, warehouseId, date)
  if (!pending.length) {
    throw new AppError(
      'conflict',
      'No hay pedidos a domicilio pendientes para ese día.',
    )
  }
  // Habitual route of each rider: the longest active, computed route they own.
  const habitual = await db
    .select()
    .from(routes)
    .where(
      and(
        eq(routes.warehouseId, warehouseId),
        eq(routes.active, true),
        inArray(routes.defaultRiderId, riderIds),
      ),
    )
  const habitualOf = new Map<string, (typeof habitual)[number]>()
  for (const route of habitual) {
    if (!route.geometry || !route.defaultRiderId) continue
    const current = habitualOf.get(route.defaultRiderId)
    if (!current || (route.distanceKm ?? 0) > (current.distanceKm ?? 0)) {
      habitualOf.set(route.defaultRiderId, route)
    }
  }
  const stops: PlanStop[] = pending.map((row) => ({
    id: row.orderId,
    point: { latitude: row.latitude, longitude: row.longitude },
  }))
  const split = assignStops(
    start,
    riderIds.map((id) => ({
      id,
      path: habitualOf.get(id)?.geometry?.coordinates ?? null,
    })),
    stops,
  )
  const byOrder = new Map(stops.map((stop) => [stop.id, stop.point]))
  const solved = await Promise.all(
    riderIds.map(async (riderId) => {
      const orderIds = split.get(riderId) ?? []
      const { order, path } = await optimizeStops(
        provider,
        start,
        orderIds.map((id) => byOrder.get(id)!),
      )
      return { riderId, orderIds: order.map((i) => orderIds[i]), path }
    }),
  )
  const used: string[] = []
  const colors = new Map<string, string>()
  for (const riderId of riderIds) {
    const preferred = habitualOf.get(riderId)?.color
    const color =
      preferred && !used.includes(preferred) ? preferred : nextRouteColor(used)
    used.push(color)
    colors.set(riderId, color)
  }
  try {
    const planId = await db.transaction(async (tx) => {
      let id: string
      if (existing) {
        const locked = await lockDraft(tx, actor, existing.id)
        await tx
          .delete(deliveryPlanRuns)
          .where(eq(deliveryPlanRuns.planId, locked.id))
        await tx
          .update(deliveryPlans)
          .set({ updatedAt: now() })
          .where(eq(deliveryPlans.id, locked.id))
        id = locked.id
      } else {
        const [created] = await tx
          .insert(deliveryPlans)
          .values({
            warehouseId,
            deliveryDate: date,
            createdBy: actor.userId,
            createdAt: now(),
            updatedAt: now(),
          })
          .returning({ id: deliveryPlans.id })
        id = created.id
      }
      // The orders may have changed while the paths were computed.
      const still = new Set(
        (await pendingOrders(tx, warehouseId, date)).map((row) => row.orderId),
      )
      if (
        solved.some((run) =>
          run.orderIds.some((orderId) => !still.has(orderId)),
        )
      ) {
        throw new AppError(
          'conflict',
          'Cambiaron los pedidos mientras se calculaba el plan. Inténtalo de nuevo.',
        )
      }
      for (const run of solved) {
        const [row] = await tx
          .insert(deliveryPlanRuns)
          .values({
            planId: id,
            riderId: run.riderId,
            color: colors.get(run.riderId)!,
            ...pathColumns(run.path),
          })
          .returning({ id: deliveryPlanRuns.id })
        if (run.orderIds.length) {
          await tx.insert(deliveryPlanStops).values(
            run.orderIds.map((orderId, position) => ({
              runId: row.id,
              orderId,
              position,
            })),
          )
        }
      }
      return id
    })
    return await readPlan(db, planId)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        'conflict',
        'Otro usuario está armando este plan. Inténtalo de nuevo.',
      )
    }
    throw error
  }
}

const stopNotFound = () =>
  new AppError('not_found', 'No encontramos esa parada.')

/** Plan and run ids of a stop, to authorize and lock before touching it. */
async function stopHead(stopId: string) {
  if (!isUuid(stopId)) throw stopNotFound()
  const head = (
    await db
      .select({
        planId: deliveryPlanRuns.planId,
        runId: deliveryPlanStops.runId,
      })
      .from(deliveryPlanStops)
      .innerJoin(
        deliveryPlanRuns,
        eq(deliveryPlanRuns.id, deliveryPlanStops.runId),
      )
      .where(eq(deliveryPlanStops.id, stopId))
  ).at(0)
  if (!head) throw stopNotFound()
  return head
}

export const orderedStopIds = async (tx: Tx, runId: string) =>
  (
    await tx
      .select({ id: deliveryPlanStops.id })
      .from(deliveryPlanStops)
      .where(eq(deliveryPlanStops.runId, runId))
      .orderBy(asc(deliveryPlanStops.position), asc(deliveryPlanStops.id))
  ).map((row) => row.id)

/**
 * Moves a stop to the end of another run of the same draft; both runs are
 * re-optimized (a run left empty loses its path).
 */
export async function moveStop(
  actor: Actor,
  input: { stopId: string; toRunId: string },
  provider: RoutingProvider = createOsrmProvider(),
): Promise<PlanView> {
  const head = await stopHead(input.stopId)
  if (!isUuid(input.toRunId))
    throw new AppError('not_found', 'No encontramos esa ruta.')
  const planId = await db.transaction(async (tx) => {
    const plan = await lockDraft(tx, actor, head.planId)
    const target = (
      await tx
        .select()
        .from(deliveryPlanRuns)
        .where(eq(deliveryPlanRuns.id, input.toRunId))
    ).at(0)
    if (!target || target.planId !== plan.id) {
      throw new AppError('not_found', 'No encontramos esa ruta.')
    }
    const stop = (
      await tx
        .select()
        .from(deliveryPlanStops)
        .where(eq(deliveryPlanStops.id, input.stopId))
    ).at(0)
    if (!stop) throw stopNotFound()
    if (stop.runId === target.id) return plan.id
    const start = await warehouseStart(tx, plan.warehouseId)
    const source = (await orderedStopIds(tx, stop.runId)).filter(
      (id) => id !== stop.id,
    )
    const destination = [...(await orderedStopIds(tx, target.id)), stop.id]
    await recomputeRun(tx, provider, start, target.id, destination, 'optimize')
    await recomputeRun(tx, provider, start, stop.runId, source, 'optimize')
    await tx
      .update(deliveryPlans)
      .set({ updatedAt: now() })
      .where(eq(deliveryPlans.id, plan.id))
    return plan.id
  })
  return readPlan(db, planId)
}

/** Sets the visiting order of a run (all its stops, once each) and recomputes its path in that order. */
export async function reorderRun(
  actor: Actor,
  input: { runId: string; stopIds: ReadonlyArray<string> },
  provider: RoutingProvider = createOsrmProvider(),
): Promise<PlanView> {
  if (!isUuid(input.runId))
    throw new AppError('not_found', 'No encontramos esa ruta.')
  const run = (
    await db
      .select()
      .from(deliveryPlanRuns)
      .where(eq(deliveryPlanRuns.id, input.runId))
  ).at(0)
  if (!run) throw new AppError('not_found', 'No encontramos esa ruta.')
  const planId = await db.transaction(async (tx) => {
    const plan = await lockDraft(tx, actor, run.planId)
    const current = await orderedStopIds(tx, run.id)
    const wanted = [...input.stopIds]
    if (
      wanted.length !== current.length ||
      new Set(wanted).size !== wanted.length ||
      wanted.some((id) => !current.includes(id))
    ) {
      throw new AppError(
        'invalid',
        'El nuevo orden debe incluir todas las paradas de la ruta, una vez.',
      )
    }
    const start = await warehouseStart(tx, plan.warehouseId)
    await recomputeRun(tx, provider, start, run.id, wanted, 'follow')
    await tx
      .update(deliveryPlans)
      .set({ updatedAt: now() })
      .where(eq(deliveryPlans.id, plan.id))
    return plan.id
  })
  return readPlan(db, planId)
}

export type ExtraLoadInput = {
  runId: string
  routeId?: string | null
  lines: ReadonlyArray<AssignLineInput>
}

/**
 * Confirms the draft: every stop's order must still be pending; each rider
 * with stops leaves with their orders (`riderId` set, En camino) and, when
 * staff add an extra free load, an assignment holding only that load. Riders
 * already on route are rejected. Empty runs are dropped.
 */
export async function confirmPlan(
  actor: Actor,
  input: { planId: string; extraLoads?: ReadonlyArray<ExtraLoadInput> },
): Promise<PlanView> {
  if (!isUuid(input.planId)) throw planNotFound()
  const extraLoads = input.extraLoads ?? []
  for (const extra of extraLoads) validateAssignLines(extra.lines)
  if (
    new Set(extraLoads.map((extra) => extra.runId)).size !== extraLoads.length
  ) {
    throw new AppError('invalid', 'Un repartidor solo lleva una carga extra.')
  }
  const planId = await db.transaction(async (tx) => {
    const plan = await lockDraft(tx, actor, input.planId)
    const runs = await tx
      .select({ run: deliveryPlanRuns, riderName: riders.name })
      .from(deliveryPlanRuns)
      .innerJoin(riders, eq(riders.id, deliveryPlanRuns.riderId))
      .where(eq(deliveryPlanRuns.planId, plan.id))
      .orderBy(asc(deliveryPlanRuns.id))
    const stopRows = runs.length
      ? await tx
          .select()
          .from(deliveryPlanStops)
          .where(
            inArray(
              deliveryPlanStops.runId,
              runs.map(({ run }) => run.id),
            ),
          )
      : []
    const full = runs.filter(({ run }) =>
      stopRows.some((stop) => stop.runId === run.id),
    )
    if (!full.length) {
      throw new AppError('conflict', 'El plan no tiene paradas que confirmar.')
    }
    if (
      extraLoads.some(
        (extra) => !full.some(({ run }) => run.id === extra.runId),
      )
    ) {
      throw new AppError(
        'invalid',
        'La carga extra debe ser de un repartidor con paradas.',
      )
    }
    const orderIds = stopRows.map((stop) => stop.orderId)
    const current = await tx
      .select({
        orderId: orderDeliveries.orderId,
        deliveryStatus: orderDeliveries.status,
        orderStatus: orders.status,
      })
      .from(orderDeliveries)
      .innerJoin(orders, eq(orders.id, orderDeliveries.orderId))
      .where(inArray(orderDeliveries.orderId, orderIds))
      .for('update', { of: [orderDeliveries, orders] })
    if (
      current.length !== orderIds.length ||
      current.some(
        (row) =>
          row.deliveryStatus !== 'Pendiente' || row.orderStatus !== 'Reservado',
      )
    ) {
      throw new AppError(
        'conflict',
        'Algún pedido del plan ya no está pendiente. Vuelve a proponer el plan.',
      )
    }
    const riderIds = full.map(({ run }) => run.riderId)
    const locked = await tx
      .select()
      .from(riders)
      .where(inArray(riders.id, riderIds))
      .orderBy(asc(riders.id))
      .for('update')
    const inactive = locked.find((rider) => !rider.active)
    if (inactive) {
      throw new AppError('conflict', `${inactive.name} está inactivo.`)
    }
    const onRoute = await tx
      .select({ riderId: riderAssignments.riderId })
      .from(riderAssignments)
      .where(
        and(
          inArray(riderAssignments.riderId, riderIds),
          eq(riderAssignments.status, 'En ruta'),
        ),
      )
    if (onRoute.length) {
      const names = full
        .filter(({ run }) => onRoute.some((row) => row.riderId === run.riderId))
        .map(({ riderName }) => riderName)
      throw new AppError(
        'conflict',
        `Ya tiene un reparto en ruta: ${names.join(', ')}.`,
      )
    }
    const stamp = now()
    for (const extra of extraLoads) {
      const run = full.find((item) => item.run.id === extra.runId)!.run
      const assignment = await assignRiderInTx(
        tx,
        actor,
        { riderId: run.riderId, routeId: extra.routeId, lines: extra.lines },
        plan.warehouseId,
      )
      await tx
        .update(deliveryPlanRuns)
        .set({ riderAssignmentId: assignment.id })
        .where(eq(deliveryPlanRuns.id, run.id))
    }
    for (const { run } of full) {
      await tx
        .update(orderDeliveries)
        .set({
          riderId: run.riderId,
          assignedAt: stamp,
          status: 'En camino',
          onTheWayAt: stamp,
        })
        .where(
          inArray(
            orderDeliveries.orderId,
            stopRows.filter((s) => s.runId === run.id).map((s) => s.orderId),
          ),
        )
    }
    const empty = runs
      .filter(({ run }) => !full.some((item) => item.run.id === run.id))
      .map(({ run }) => run.id)
    if (empty.length) {
      await tx
        .delete(deliveryPlanRuns)
        .where(inArray(deliveryPlanRuns.id, empty))
    }
    await tx
      .update(deliveryPlans)
      .set({ status: 'Confirmado', confirmedAt: stamp, updatedAt: stamp })
      .where(eq(deliveryPlans.id, plan.id))
    return plan.id
  })
  return readPlan(db, planId)
}
