/**
 * Delivery demo for development (home delivery, rider app, store app). It goes
 * through the real services and is idempotent: everything is found by name or
 * login first, so it runs on the empty dev seed and also on a database that
 * already has data. It never deletes or overwrites what exists, and it is not
 * part of the production seed.
 */
import { and, asc, eq, sql } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { demoProfileFor, deliveryCutoff } from '#/db/seed/delivery-demo-data'
import type { DemoWarehouse } from '#/db/seed/delivery-demo-data'
import { AppError } from '#/lib/errors'
import type { Actor } from '#/modules/access/lib/policy'
import { presentations } from '#/modules/catalog/db/schema'
import { customers } from '#/modules/customers/db/schema'
import { createCustomer } from '#/modules/customers/services/customers'
import { deliveryZones, orderDeliveries } from '#/modules/deliveries/db/schema'
import { placeDeliveryOrder } from '#/modules/deliveries/services/deliveries'
import {
  readDeliveryCutoff,
  setDeliveryEnabled,
  setWarehouseDelivery,
} from '#/modules/deliveries/services/delivery-settings'
import { lots } from '#/modules/inventory/db/schema'
import { orders } from '#/modules/orders/db/schema'
import { riders } from '#/modules/riders/db/schema'
import { grantRiderAccess } from '#/modules/riders/services/rider-access'
import { createRider } from '#/modules/riders/services/riders'
import { routes } from '#/modules/routes/db/schema'
import { optimizeRoute } from '#/modules/routes/services/route-planning'
import {
  createRoute,
  listRoutes,
  saveRoutePoints,
} from '#/modules/routes/services/routes'
import type { RoutingProvider } from '#/modules/routes/services/routing'
import { grantStoreAccess } from '#/modules/store/services/store-access'
import { warehouses } from '#/modules/warehouses/db/schema'

export type DemoLogin = {
  surface: 'Consola web' | 'App de clientes' | 'App de repartidor'
  role: string
  user: string
  password: string
  warehouse: string
}

export type DemoSummary = {
  logins: Array<DemoLogin>
  /** Human-readable facts: what was created, what was skipped and why. */
  notes: Array<string>
}

/** Pending delivery orders placed per run, at most. */
const maxSeedOrders = 6

const usernameTaken = async (username: string) =>
  (
    await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.username, username))
  ).length > 0

/** Box presentations of the warehouse with plenty of free stock. */
async function stockedBoxes(warehouseId: string) {
  const free = sql<number>`coalesce(sum(${lots.onHand} - ${lots.reserved}), 0)::int`
  return db
    .select({ id: presentations.id, factor: presentations.factor })
    .from(presentations)
    .innerJoin(lots, eq(lots.productId, presentations.productId))
    .where(
      and(
        eq(lots.warehouseId, warehouseId),
        eq(presentations.active, true),
        eq(presentations.isDefault, true),
      ),
    )
    .groupBy(presentations.id, presentations.factor)
    .having(sql`${free} >= ${presentations.factor} * 6`)
    .orderBy(asc(presentations.id))
    .limit(12)
}

async function ensureLocation(
  owner: Actor,
  warehouseId: string,
  profile: DemoWarehouse,
  notes: Array<string>,
) {
  const [row] = await db
    .select({
      latitude: warehouses.latitude,
      longitude: warehouses.longitude,
    })
    .from(warehouses)
    .where(eq(warehouses.id, warehouseId))
  const rings = await db
    .select({ maxKm: deliveryZones.maxKm, feeCents: deliveryZones.feeCents })
    .from(deliveryZones)
    .where(eq(deliveryZones.warehouseId, warehouseId))
  if (row.latitude === null || row.longitude === null || !rings.length) {
    await setWarehouseDelivery(owner, {
      warehouseId,
      latitude: row.latitude ?? profile.location.latitude,
      longitude: row.longitude ?? profile.location.longitude,
      rings: rings.length ? rings : profile.rings,
    })
    notes.push('Ubicación y zonas de reparto configuradas.')
  }
}

async function ensureCustomers(
  owner: Actor,
  warehouseId: string,
  warehouseName: string,
  profile: DemoWarehouse,
  password: string,
  summary: DemoSummary,
) {
  const ready: Array<{
    customerId: string
    userId: string
    name: string
    seedOrder: boolean
  }> = []
  for (const demo of profile.customers) {
    let row = (
      await db
        .select()
        .from(customers)
        .where(
          and(
            eq(customers.warehouseId, warehouseId),
            eq(customers.name, demo.name),
          ),
        )
    ).at(0)
    if (!row) {
      const created = await createCustomer(owner, {
        warehouseId,
        name: demo.name,
        contact: demo.contact,
        phone: demo.phone,
        addresses: [demo.address],
      })
      row = (
        await db.select().from(customers).where(eq(customers.id, created.id))
      )[0]
      summary.notes.push(`Cliente creado: ${demo.name}.`)
    }
    if (!row.userId) {
      if (await usernameTaken(demo.username)) {
        summary.notes.push(
          `Sin acceso a la tienda para ${demo.name}: el usuario «${demo.username}» ya existe en otra cuenta.`,
        )
        continue
      }
      await grantStoreAccess(owner, {
        customerId: row.id,
        username: demo.username,
        password,
      })
      row = (
        await db.select().from(customers).where(eq(customers.id, row.id))
      )[0]
    }
    const login = (
      await db
        .select({ username: user.username })
        .from(user)
        .where(eq(user.id, row.userId!))
    ).at(0)
    if (login?.username === demo.username) {
      summary.logins.push({
        surface: 'App de clientes',
        role: 'Cliente',
        user: demo.username,
        password,
        warehouse: warehouseName,
      })
    } else {
      summary.notes.push(
        `${demo.name} ya tenía acceso con otro usuario (${login?.username ?? 'correo'}); no se cambió.`,
      )
    }
    ready.push({
      customerId: row.id,
      userId: row.userId!,
      name: row.name,
      seedOrder: demo.seedOrder,
    })
  }
  return ready
}

async function ensureRiders(
  owner: Actor,
  warehouseId: string,
  warehouseName: string,
  profile: DemoWarehouse,
  password: string,
  summary: DemoSummary,
  provider: RoutingProvider | undefined,
) {
  for (const demo of profile.riders) {
    const byLogin = (
      await db
        .select({ rider: riders })
        .from(riders)
        .innerJoin(user, eq(user.id, riders.userId))
        .where(eq(user.username, demo.username))
    ).at(0)?.rider
    let rider =
      byLogin ??
      (
        await db
          .select()
          .from(riders)
          .where(
            and(
              eq(riders.warehouseId, warehouseId),
              eq(riders.name, demo.name),
            ),
          )
      ).at(0)
    if (!rider) {
      rider = await createRider(owner, { warehouseId, name: demo.name })
      summary.notes.push(`Repartidor creado: ${demo.name}.`)
    }
    if (!rider.userId) {
      if (await usernameTaken(demo.username)) {
        summary.notes.push(
          `Sin acceso a la app para ${demo.name}: el usuario «${demo.username}» ya existe en otra cuenta.`,
        )
      } else {
        await grantRiderAccess(owner, {
          riderId: rider.id,
          username: demo.username,
          password,
        })
        rider = { ...rider, userId: 'granted' }
      }
    }
    if (rider.userId) {
      summary.logins.push({
        surface: 'App de repartidor',
        role: 'Repartidor',
        user: demo.username,
        password,
        warehouse: warehouseName,
      })
    }
    await ensureRoute(owner, warehouseId, rider.id, demo, summary, provider)
  }
}

async function ensureRoute(
  owner: Actor,
  warehouseId: string,
  riderId: string,
  demo: DemoWarehouse['riders'][number],
  summary: DemoSummary,
  provider: RoutingProvider | undefined,
) {
  try {
    let route = (await listRoutes(owner, { warehouseId })).find(
      (row) => row.name === demo.route.name,
    )
    if (!route) {
      route = await createRoute(owner, {
        warehouseId,
        name: demo.route.name,
        defaultRiderId: riderId,
      })
      await saveRoutePoints(owner, {
        routeId: route.id,
        points: demo.route.points,
      })
      summary.notes.push(`Ruta creada: ${demo.route.name}.`)
    }
    const stored = (
      await db.select().from(routes).where(eq(routes.id, route.id))
    )[0]
    if (!stored.geometry) {
      try {
        await optimizeRoute(owner, { routeId: route.id }, provider)
      } catch (error) {
        if (!(error instanceof AppError)) throw error
        summary.notes.push(
          `${demo.route.name} sin trayecto calculado (${error.message}) Calcúlalo desde Rutas con OSRM encendido.`,
        )
      }
    }
  } catch (error) {
    if (!(error instanceof AppError)) throw error
    summary.notes.push(`Ruta «${demo.route.name}» no creada: ${error.message}`)
  }
}

async function placeDemoOrders(
  warehouseId: string,
  ready: Awaited<ReturnType<typeof ensureCustomers>>,
  profile: DemoWarehouse,
  summary: DemoSummary,
) {
  const stocked = await stockedBoxes(warehouseId)
  if (!stocked.length) {
    summary.notes.push('Sin existencias suficientes: no se crearon pedidos.')
    return
  }
  let placed = 0
  for (const [index, customer] of ready.entries()) {
    if (!customer.seedOrder || placed >= maxSeedOrders) continue
    const already = await db
      .select({ id: orderDeliveries.orderId })
      .from(orderDeliveries)
      .innerJoin(orders, eq(orders.id, orderDeliveries.orderId))
      .where(eq(orders.customerId, customer.customerId))
      .limit(1)
    if (already.length) continue
    const demo = profile.customers.find((row) => row.name === customer.name)!
    try {
      await placeDeliveryOrder(
        {
          userId: customer.userId,
          customerId: customer.customerId,
          customerName: customer.name,
        },
        {
          warehouseId,
          lines: [
            { presentationId: stocked[index % stocked.length].id, quantity: 1 },
            {
              presentationId: stocked[(index + 5) % stocked.length].id,
              quantity: 1 + (index % 2),
            },
          ],
          delivery: {
            address: demo.delivery.address,
            references: 'Pedido de demostración',
            phone: demo.phone.replace(/\s/g, ''),
            latitude: demo.delivery.latitude,
            longitude: demo.delivery.longitude,
          },
        },
      )
      placed += 1
    } catch (error) {
      if (!(error instanceof AppError)) throw error
      summary.notes.push(
        `Pedido de ${customer.name} no creado: ${error.message}`,
      )
    }
  }
  summary.notes.push(
    `Pedidos a domicilio pendientes creados: ${placed} (para la fecha que decide el corte).`,
  )
}

/**
 * Prepares one warehouse: delivery on, coordinates and rings, customers with
 * store login and pin, riders with app login and habitual route, and a few
 * pending delivery orders. Safe to rerun.
 */
export async function seedDeliveryDemo({
  owner,
  warehouseName,
  password,
  provider,
}: {
  owner: Actor
  warehouseName: string
  password: string
  /** Routing provider; defaults to OSRM from `OSRM_URL`. */
  provider?: RoutingProvider
}): Promise<DemoSummary> {
  const summary: DemoSummary = { logins: [], notes: [] }
  const profile = demoProfileFor(warehouseName)
  const warehouse = (
    await db
      .select({ id: warehouses.id })
      .from(warehouses)
      .where(eq(warehouses.name, warehouseName))
  ).at(0)
  if (!profile || !warehouse) {
    summary.notes.push(`Sin datos de demostración para «${warehouseName}».`)
    return summary
  }
  await setDeliveryEnabled(owner, true)
  if ((await readDeliveryCutoff()) !== deliveryCutoff) {
    summary.notes.push(
      `Hora de corte distinta de ${deliveryCutoff}: se respeta la configurada.`,
    )
  }
  await ensureLocation(owner, warehouse.id, profile, summary.notes)
  const ready = await ensureCustomers(
    owner,
    warehouse.id,
    warehouseName,
    profile,
    password,
    summary,
  )
  await ensureRiders(
    owner,
    warehouse.id,
    warehouseName,
    profile,
    password,
    summary,
    provider,
  )
  await placeDemoOrders(warehouse.id, ready, profile, summary)
  return summary
}
