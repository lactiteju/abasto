/**
 * Live demo (development only): everything the web console and the mobile apps
 * can show today, on top of `seedDatabase` and `seedOrdersDemo`. It goes
 * through the real services; past dates use the service clock.
 */
import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { demoProfileFor } from '#/db/seed/delivery-demo-data'
import type { DemoLogin, DemoSummary } from '#/db/seed/delivery-demo'
import {
  damagedMilkPhoto,
  demoBranches,
  demoIncidents,
  demoRegistrations,
  riderPhones,
  roadRider,
  storefrontPhotos,
} from '#/db/seed/live-demo-data'
import { AppError } from '#/lib/errors'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import type { Actor } from '#/modules/access/lib/policy'
import { presentations, products } from '#/modules/catalog/db/schema'
import { customerBranches, customers } from '#/modules/customers/db/schema'
import {
  createBranch,
  listBranches,
  setBranchPhoto,
  updateBranch,
} from '#/modules/customers/services/branches'
import { addDays } from '#/modules/deliveries/lib/delivery-date'
import { assignOrdersToRider } from '#/modules/deliveries/services/delivery-assignment'
import { placeDeliveryOrder } from '#/modules/deliveries/services/deliveries'
import { setOrdersReady } from '#/modules/deliveries/services/delivery-ready'
import { settleRiderDeliveries } from '#/modules/deliveries/services/stop-marks'
import { incidents } from '#/modules/incidents/db/schema'
import {
  createIncident,
  resolveIncident,
} from '#/modules/incidents/services/incidents'
import {
  createSupplierOrder,
  getSupplierOrder,
  receiveSupplierOrder,
} from '#/modules/inventory/services/supplier-orders'
import { businessDate, useClock } from '#/modules/orders/services/clock'
import { pickupOrder } from '#/modules/orders/services/order-actions'
import { createOrder } from '#/modules/orders/services/orders'
import { registrationRequests } from '#/modules/registrations/db/schema'
import {
  approveRegistration,
  rejectRegistration,
  submitRegistration,
} from '#/modules/registrations/services/registrations'
import { riders } from '#/modules/riders/db/schema'
import {
  assignmentSalesTotals,
  createRiderSale,
  getRiderLoad,
} from '#/modules/riders/services/rider-sales'
import type { SignedRider } from '#/modules/riders/services/rider-access'
import {
  failStopAsRider,
  getRiderToday,
  markStopAsRider,
  recordRiderLocations,
  visitRoutePoint,
} from '#/modules/riders/services/rider-outing'
import { registerRider } from '#/modules/riders/services/rider-registration'
import {
  assignRider,
  settleAssignment,
} from '#/modules/riders/services/assignments'
import { updateRider } from '#/modules/riders/services/riders'
import { optimizeRoute } from '#/modules/routes/services/route-planning'
import {
  createRoute,
  getRoute,
  saveRoutePoints,
} from '#/modules/routes/services/routes'
import type { RoutingProvider } from '#/modules/routes/services/routing'
import type { StoreCustomer } from '#/modules/store/services/store-access'
import { warehouses } from '#/modules/warehouses/db/schema'

/** Keeps nothing: the seeded photos are then pointed at public URLs. */
const seedStorage: ObjectStorage = {
  put: async () => {},
  delete: async () => {},
  publicUrl: (key) => key,
  keyFromUrl: () => null,
}

/** Just enough bytes to pass the image check. */
const tinyPng = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
])

/** SKUs (all LALA) restocked for the outings, loads and incident orders. */
const restockSkus = ['13455', '25023', '23431', '1271']
const restockBoxes = 60

/** Runs `run` with the service clock at `instant`. */
async function at<T>(instant: Date, run: () => Promise<T>): Promise<T> {
  useClock(() => instant)
  try {
    return await run()
  } finally {
    useClock(null)
  }
}

/** A wall-clock time `days` from today, warehouse time (UTC-6, no DST). */
const localTime = (days: number, time: string) =>
  new Date(`${addDays(businessDate(new Date()), days)}T${time}:00-06:00`)

/** When an order due `days` from today was placed: noon the day before. */
function placedFor(days: number) {
  const noon = localTime(days - 1, '12:00')
  const current = new Date()
  return noon < current ? noon : current
}

type Shopper = StoreCustomer & { name: string }
type Box = { presentationId: string; productId: string }

type Warehouse = {
  id: string
  name: string
  shoppers: Array<Shopper>
  boxes: Array<Box>
}

async function shoppersOf(warehouseId: string): Promise<Array<Shopper>> {
  const rows = await db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.warehouseId, warehouseId),
        eq(customers.active, true),
        isNotNull(customers.userId),
      ),
    )
    .orderBy(asc(customers.name))
  return rows.map((row) => ({
    userId: row.userId!,
    customerId: row.id,
    customerName: row.name,
    name: row.name,
  }))
}

/** Restocks through a supplier order and returns the box of each product. */
async function restock(owner: Actor, warehouseId: string): Promise<Array<Box>> {
  const rows = await db
    .select({
      presentationId: presentations.id,
      productId: products.id,
      supplierId: products.supplierId,
    })
    .from(products)
    .innerJoin(presentations, eq(presentations.productId, products.id))
    .where(
      and(
        inArray(products.sku, restockSkus),
        eq(presentations.isDefault, true),
      ),
    )
    .orderBy(asc(products.sku))
  const order = await createSupplierOrder(owner, {
    supplierId: rows[0].supplierId!,
    warehouseId,
    lines: rows.map((row) => ({
      productId: row.productId,
      boxes: restockBoxes,
    })),
  })
  const stored = await getSupplierOrder(owner, order.id)
  await receiveSupplierOrder(owner, {
    purchaseId: order.id,
    lines: stored.lines.map((line) => ({
      lineId: line.id,
      receivedBoxes: line.boxes,
      damagedBoxes: 0,
      expiresOn: addDays(businessDate(), 60),
      noExpiry: false,
    })),
  })
  return rows
}

async function loadWarehouse(owner: Actor, name: string): Promise<Warehouse> {
  const [row] = await db
    .select({ id: warehouses.id })
    .from(warehouses)
    .where(eq(warehouses.name, name))
  return {
    id: row.id,
    name,
    shoppers: await shoppersOf(row.id),
    boxes: await restock(owner, row.id),
  }
}

async function riderNamed(
  warehouse: Warehouse,
  name: string,
): Promise<SignedRider> {
  const [row] = await db
    .select()
    .from(riders)
    .where(and(eq(riders.warehouseId, warehouse.id), eq(riders.name, name)))
  return {
    userId: row.userId!,
    riderId: row.id,
    riderName: row.name,
    warehouseId: warehouse.id,
    warehouseName: warehouse.name,
  }
}

/** Places `count` delivery orders due `days` from today, rotating customers. */
async function placeOrders(
  warehouse: Warehouse,
  days: number,
  count: number,
  offset: number,
) {
  const profile = demoProfileFor(warehouse.name)!
  const ids: Array<string> = []
  for (let index = offset; index < offset + count; index += 1) {
    const shopper = warehouse.shoppers[index % warehouse.shoppers.length]
    const demo = profile.customers.find((row) => row.name === shopper.name)!
    ids.push(
      await at(placedFor(days), () =>
        placeDeliveryOrder(shopper, {
          warehouseId: warehouse.id,
          lines: [
            {
              presentationId:
                warehouse.boxes[index % warehouse.boxes.length].presentationId,
              quantity: 1,
            },
          ],
          delivery: {
            address: demo.delivery.address,
            references: 'Pedido de demostración',
            phone: demo.phone.replace(/\s/g, ''),
            latitude: demo.delivery.latitude,
            longitude: demo.delivery.longitude,
          },
        }),
      ),
    )
  }
  return ids
}

async function markReady(
  owner: Actor,
  warehouse: Warehouse,
  orderIds: Array<string>,
) {
  await setOrdersReady(owner, {
    warehouseId: warehouse.id,
    orderIds,
    ready: true,
  })
}

/** Ready orders handed to the rider; false (with a note) when routing fails. */
async function dispatch(
  owner: Actor,
  warehouse: Warehouse,
  rider: SignedRider,
  days: number,
  orderIds: Array<string>,
  provider: RoutingProvider | undefined,
  notes: Array<string>,
) {
  await markReady(owner, warehouse, orderIds)
  try {
    await assignOrdersToRider(
      owner,
      {
        warehouseId: warehouse.id,
        // Not the service clock: it may be set in the past here.
        date: addDays(businessDate(new Date()), days),
        riderId: rider.riderId,
        orderIds,
      },
      provider,
    )
    return true
  } catch (error) {
    if (!(error instanceof AppError)) throw error
    notes.push(
      `Salida de ${rider.riderName} sin crear (${error.message}) Sus pedidos quedan listos sin repartidor.`,
    )
    return false
  }
}

const todayStops = async (rider: SignedRider) =>
  (await getRiderToday(rider)).runs.flatMap((run) =>
    run.date === businessDate() ? run.stops : [],
  )

/** Recent GPS fixes, one every three minutes, ending now. */
const fixes = (latitude: number, longitude: number) =>
  [4, 3, 2, 1, 0].map((step) => ({
    latitude: latitude - step * 0.0006,
    longitude: longitude - step * 0.0006,
    accuracy: 10,
    recordedAt: new Date(Date.now() - step * 180_000),
  }))

async function seedOutings(
  owner: Actor,
  tejupilco: Warehouse,
  arcelia: Warehouse,
  provider: RoutingProvider | undefined,
  notes: Array<string>,
) {
  const rosa = await riderNamed(tejupilco, 'Rosa Demo')
  const juan = await riderNamed(tejupilco, 'Juan Demo')
  const pedro = await riderNamed(arcelia, 'Pedro Demo')

  // Yesterday: Rosa delivered, missed one stop and was settled.
  const past = await placeOrders(tejupilco, -1, 3, 0)
  const left = await at(localTime(-1, '09:00'), () =>
    dispatch(owner, tejupilco, rosa, -1, past, provider, notes),
  )
  if (left) {
    await at(localTime(-1, '11:00'), async () => {
      const stops = (await getRiderToday(rosa)).runs.flatMap((run) => run.stops)
      for (const [index, stop] of stops.entries()) {
        const mark = { stopId: stop.id, markId: crypto.randomUUID() }
        if (index === stops.length - 1) {
          await failStopAsRider(rosa, { ...mark, reason: 'No estaba' })
        } else await markStopAsRider(rosa, mark)
      }
    })
    await at(localTime(-1, '15:00'), () =>
      settleRiderDeliveries(owner, {
        warehouseId: tejupilco.id,
        riderId: rosa.riderId,
      }),
    )
  }

  // Today: Juan is on the road (one delivery, cash still with the rider).
  const onTheRoad = await placeOrders(tejupilco, 0, 4, 3)
  if (await dispatch(owner, tejupilco, juan, 0, onTheRoad, provider, notes)) {
    const [first] = await todayStops(juan)
    await markStopAsRider(juan, {
      stopId: first.id,
      markId: crypto.randomUUID(),
    })
    await recordRiderLocations(juan, fixes(first.latitude, first.longitude))
  }

  // Today, not started: Rosa in Tejupilco and Pedro in Arcelia.
  const waiting = await placeOrders(tejupilco, 0, 2, 7)
  await dispatch(owner, tejupilco, rosa, 0, waiting, provider, notes)
  const south = await placeOrders(arcelia, 0, 3, 0)
  await dispatch(owner, arcelia, pedro, 0, south, provider, notes)

  // Tomorrow: new orders to review and ready orders without a rider.
  await placeOrders(tejupilco, 1, 2, 1)
  await markReady(owner, tejupilco, await placeOrders(tejupilco, 1, 2, 5))
}

/** The third rider of Tejupilco, who sells on the road. */
async function seedRoadRider(
  owner: Actor,
  warehouse: Warehouse,
  password: string,
  provider: RoutingProvider | undefined,
  notes: Array<string>,
) {
  await registerRider(owner, {
    warehouseId: warehouse.id,
    name: roadRider.name,
    phone: roadRider.phone,
    username: roadRider.username,
    password,
  })
  const rider = await riderNamed(warehouse, roadRider.name)
  const route = await createRoute(owner, {
    warehouseId: warehouse.id,
    name: roadRider.route.name,
    defaultRiderId: rider.riderId,
  })
  await saveRoutePoints(owner, {
    routeId: route.id,
    points: roadRider.route.points,
  })
  try {
    await optimizeRoute(owner, { routeId: route.id }, provider)
  } catch (error) {
    if (!(error instanceof AppError)) throw error
    notes.push(
      `${roadRider.route.name} sin trayecto calculado (${error.message})`,
    )
  }
  const load = (boxes: number) =>
    assignRider(owner, {
      riderId: rider.riderId,
      routeId: route.id,
      lines: warehouse.boxes
        .slice(0, 3)
        .map(({ productId }) => ({ productId, boxes })),
    })
  /** A declared sale of one box of the given product of the load. */
  const sell = async (line: number, customerId: string | null) => {
    const { items } = await getRiderLoad(rider)
    const item = items[line]
    const box = item.presentations.reduce((a, b) =>
      b.factor > a.factor ? b : a,
    )
    await createRiderSale(rider, {
      saleId: crypto.randomUUID(),
      customerId,
      lines: [{ presentationId: box.id, quantity: 1 }],
      cashReceivedCents: Math.ceil(box.priceCents / 10_000) * 10_000,
    })
  }

  // Yesterday's load, already settled with damaged pieces.
  const previous = await at(localTime(-1, '09:00'), () => load(3))
  await at(localTime(-1, '11:00'), () => sell(0, null))
  await at(localTime(-1, '17:00'), async () => {
    const { soldByProduct, cashCents } = await assignmentSalesTotals(
      db,
      previous.id,
    )
    await settleAssignment(owner, {
      assignmentId: previous.id,
      deliveredCents: cashCents,
      lines: previous.lines.map((line, index) => {
        const scrap = index === 0 ? 2 : 0
        const sold = soldByProduct.get(line.productId) ?? 0
        return {
          lineId: line.id,
          units: line.assignedQuantity - sold - scrap,
          scrap,
        }
      }),
    })
  })

  // Today's load, still on the road.
  await load(4)
  const [point] = (await getRoute(owner, { routeId: route.id })).points
  await visitRoutePoint(rider, {
    pointId: point.id,
    markId: crypto.randomUUID(),
  })
  await sell(0, warehouse.shoppers[0].customerId)
  await sell(1, null)
  await recordRiderLocations(rider, fixes(point.latitude, point.longitude))
}

async function seedBranches() {
  for (const [name, branches] of Object.entries(demoBranches)) {
    const [customer] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.name, name))
    const existing = await listBranches(customer.id, seedStorage)
    for (const [index, { photo, ...fields }] of branches.entries()) {
      const saved = existing[index]
        ? await updateBranch(
            customer.id,
            existing[index].id,
            fields,
            seedStorage,
          )
        : await createBranch(customer.id, fields, seedStorage)
      if (photo === null) continue
      await setBranchPhoto(customer.id, saved.id, tinyPng, seedStorage)
      await db
        .update(customerBranches)
        .set({ photoKey: storefrontPhotos[photo] })
        .where(eq(customerBranches.id, saved.id))
    }
  }
}

async function seedRegistrations(
  owner: Actor,
  byName: Map<string, Warehouse>,
  password: string,
  logins: Array<DemoLogin>,
) {
  for (const demo of demoRegistrations) {
    const { warehouse, photo, outcome, ...fields } = demo
    const request = await submitRegistration(
      { ...fields, warehouseId: byName.get(warehouse)!.id },
      tinyPng,
      seedStorage,
    )
    await db
      .update(registrationRequests)
      .set({ photoKey: storefrontPhotos[photo] })
      .where(eq(registrationRequests.id, request.id))
    if (outcome.status === 'rejected') {
      await rejectRegistration(owner, request.id, outcome.reason)
    }
    if (outcome.status === 'approved') {
      await approveRegistration(owner, request.id, {
        username: outcome.username,
        password,
      })
      logins.push({
        surface: 'App de clientes',
        role: 'Cliente',
        user: outcome.username,
        password,
        warehouse,
      })
    }
  }
}

/** A counter order picked up today, paid in cash. */
async function pickedUp(
  owner: Actor,
  warehouse: Warehouse,
  shopper: Shopper,
  index: number,
) {
  const order = await createOrder(owner, {
    warehouseId: warehouse.id,
    customerId: shopper.customerId,
    lines: [0, 1].map((step) => ({
      presentationId:
        warehouse.boxes[(index + step) % warehouse.boxes.length].presentationId,
      quantity: 1,
    })),
  })
  await pickupOrder(owner, order.id, {
    terms: 'contado',
    tenderedCents: Math.ceil(order.totalCents / 10_000) * 10_000,
  })
  return order
}

/**
 * One picked-up order per customer with app access (featured products and
 * «volver a pedir»); the incidents are reported on some of them.
 */
async function seedHistoryAndIncidents(owner: Actor, list: Array<Warehouse>) {
  for (const warehouse of list) {
    // Read again: approved registrations added customers.
    const shoppers = await shoppersOf(warehouse.id)
    for (const [index, shopper] of shoppers.entries()) {
      const order = await pickedUp(owner, warehouse, shopper, index)
      const demo = demoIncidents.find(
        (row) =>
          row.warehouse === warehouse.name && row.customer === shopper.name,
      )
      if (!demo) continue
      const created = await createIncident(
        shopper,
        order.id,
        {
          lineId: order.lines[0].id,
          type: demo.type,
          quantity: 1,
          description: demo.description,
        },
        tinyPng,
        seedStorage,
      )
      await db
        .update(incidents)
        .set({ photoKey: damagedMilkPhoto })
        .where(eq(incidents.id, created.id))
      if (demo.resolution) {
        await resolveIncident(owner, created.id, demo.resolution)
      }
    }
  }
}

export async function seedLiveDemo({
  owner,
  password,
  provider,
}: {
  owner: Actor
  /** Password of the new app logins. */
  password: string
  /** Routing provider; defaults to OSRM from `OSRM_URL`. */
  provider?: RoutingProvider
}): Promise<DemoSummary> {
  const summary: DemoSummary = { logins: [], notes: [] }
  const tejupilco = await loadWarehouse(owner, 'Tejupilco')
  const arcelia = await loadWarehouse(owner, 'Arcelia')

  const team = await db
    .select({ id: riders.id, name: riders.name })
    .from(riders)
    .innerJoin(user, eq(user.id, riders.userId))
  for (const rider of team) {
    const phone = riderPhones[rider.name]
    if (phone) {
      await updateRider(owner, { riderId: rider.id, name: rider.name, phone })
    }
  }

  await seedBranches()
  await seedOutings(owner, tejupilco, arcelia, provider, summary.notes)
  await seedRoadRider(owner, tejupilco, password, provider, summary.notes)
  summary.logins.push({
    surface: 'App de repartidor',
    role: 'Repartidor (venta en ruta)',
    user: roadRider.username,
    password,
    warehouse: tejupilco.name,
  })
  await seedRegistrations(
    owner,
    new Map([tejupilco, arcelia].map((row) => [row.name, row])),
    password,
    summary.logins,
  )
  await seedHistoryAndIncidents(owner, [tejupilco, arcelia])
  return summary
}
