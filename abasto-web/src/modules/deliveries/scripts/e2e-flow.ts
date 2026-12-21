/**
 * DEV ONLY. Not imported by app code.
 * Usage: bun src/modules/deliveries/scripts/e2e-flow.ts
 *
 * Automated proof of the delivery flow against a RUNNING dev server (default
 * http://localhost:3200) that uses the same database as this script:
 *   customer login → quote → place the order (HTTP) → staff: ready + assign
 *   (services) → the day advances → rider login → today → mark delivered
 *   (HTTP, idempotent replay) → staff settles the rider → asserts the order
 *   is closed, the cash entered the drawer and the stock moved.
 * Needs the demo logins (`bun run db:seed` or `bun run db:seed:delivery`).
 * Env: BASE_URL, E2E_WAREHOUSE (Tejupilco, then Centro), E2E_CUSTOMER
 * (donpepe), E2E_RIDER (rosa), SEED_PASSWORD, OSRM_URL (default local OSRM).
 * Leaves its order in the database (rerunnable). Exit code 0 only if all pass.
 */
import { randomUUID } from 'node:crypto'
import { and, eq, inArray, sql } from 'drizzle-orm'
import {
  cartRequestSchema,
  deliveryQuoteSchema,
  orderSchema,
  riderMarkStopResultSchema,
  riderMeSchema,
  riderTodaySchema,
  warehousesSchema,
  catalogSchema,
  ordersSchema,
} from '@abasto/store-contracts'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { demoProfileFor } from '#/db/seed/delivery-demo-data'
import { defaultSeedPassword } from '#/db/seed/seed'
import { cashMovements, cashSessions } from '#/modules/cash/db/schema'
import { openCashSession } from '#/modules/cash/services/cash-sessions'
import { presentations } from '#/modules/catalog/db/schema'
import { orderDeliveries } from '#/modules/deliveries/db/schema'
import { assignOrdersToRider } from '#/modules/deliveries/services/delivery-assignment'
import { setDeliveryReady } from '#/modules/deliveries/services/delivery-ready'
import { settleRiderDeliveries } from '#/modules/deliveries/services/stop-marks'
import { lots } from '#/modules/inventory/db/schema'
import { orders } from '#/modules/orders/db/schema'
import { businessDate } from '#/modules/orders/services/clock'
import { riders } from '#/modules/riders/db/schema'
import { advanceDeliveryDay } from '#/modules/deliveries/scripts/advance-delivery-day'

process.env.OSRM_URL ??= 'http://127.0.0.1:55500'
const baseUrl = (process.env.BASE_URL ?? 'http://localhost:3200').replace(
  /\/+$/,
  '',
)
const password = process.env.SEED_PASSWORD ?? defaultSeedPassword
const customerLogin = process.env.E2E_CUSTOMER ?? 'donpepe'
const riderLogin = process.env.E2E_RIDER ?? 'rosa'

let step = 0
const ok = (message: string) => console.log(`✓ ${++step}. ${message}`)
function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`✗ ${message}`)
}

async function login(username: string) {
  const response = await fetch(`${baseUrl}/api/auth/sign-in/username`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: baseUrl },
    body: JSON.stringify({ username, password }),
  })
  check(
    response.ok,
    `login de «${username}» falló (HTTP ${response.status}). ¿Corriste la seed?`,
  )
  return response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ')
}

async function api<T>(
  cookie: string,
  path: string,
  parse: (value: unknown) => T,
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${baseUrl}/api/mobile/v1${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { cookie, 'content-type': 'application/json', origin: baseUrl },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json: unknown = await response.json()
  check(
    response.ok,
    `${path} → HTTP ${response.status}: ${JSON.stringify(json)}`,
  )
  return parse(json)
}

/** Units on hand and reserved of a product in a warehouse. */
async function stockOf(productId: string, warehouseId: string) {
  const [row] = await db
    .select({
      onHand: sql<number>`coalesce(sum(${lots.onHand}), 0)::int`,
      reserved: sql<number>`coalesce(sum(${lots.reserved}), 0)::int`,
    })
    .from(lots)
    .where(
      and(eq(lots.productId, productId), eq(lots.warehouseId, warehouseId)),
    )
  return row
}

async function main() {
  const owner = (
    await db.select({ id: user.id }).from(user).where(eq(user.role, 'owner'))
  ).at(0)
  check(owner, 'No hay dueño en la base.')
  const staff = {
    userId: owner.id,
    role: 'owner' as const,
    assignments: new Map(),
  }
  const config = await fetch(`${baseUrl}/api/mobile/v1/config`)
  check(config.ok, `El servidor no responde en ${baseUrl}.`)
  ok(`Servidor en ${baseUrl} y base compartida`)

  // 1–3. Customer: login, catalog, quote, place the order.
  const customer = await login(customerLogin)
  const stores = await api(customer, '/warehouses', (v) =>
    warehousesSchema.parse(v),
  )
  const warehouse = [process.env.E2E_WAREHOUSE, 'Tejupilco', 'Centro']
    .filter((name): name is string => Boolean(name))
    .map((name) => stores.find((store) => store.name === name))
    .find(Boolean)
  check(warehouse, 'No encontré el almacén (Tejupilco / Centro) en la tienda.')
  const catalog = await api(
    customer,
    `/catalog?warehouseId=${warehouse.id}`,
    (v) => catalogSchema.parse(v),
  )
  const picks = catalog
    .flatMap((product) =>
      product.presentations
        .filter((p) => p.isDefault && p.availability === 'Disponible')
        .map((p) => ({ product, presentation: p })),
    )
    .slice(0, 2)
  check(picks.length === 2, 'No hay dos productos disponibles en el catálogo.')
  ok(`Cliente «${customerLogin}» con sesión; catálogo de ${warehouse.name}`)

  const pin = demoProfileFor(warehouse.name)?.customers.find(
    (c) => c.username === customerLogin,
  )?.delivery ?? {
    address: 'Calle Hidalgo 12, Tejupilco',
    latitude: 18.9062,
    longitude: -100.1521,
  }
  const quote = await api(
    customer,
    '/delivery/quote',
    (v) => deliveryQuoteSchema.parse(v),
    { warehouseId: warehouse.id, lat: pin.latitude, lng: pin.longitude },
  )
  check(
    quote.inRange && quote.feeCents !== null,
    'La dirección quedó fuera de zona.',
  )
  check(
    quote.deliveryDate > businessDate(),
    'La entrega no es para un día posterior a hoy.',
  )
  ok(
    `Cotización: ${quote.distanceKm} km, envío $${(quote.feeCents / 100).toFixed(2)}, entrega ${quote.deliveryDate} (corte ${quote.cutoff})`,
  )

  const productIds = picks.map(({ product }) => product.id)
  const stockBefore = new Map(
    await Promise.all(
      productIds.map(
        async (id) => [id, await stockOf(id, warehouse.id)] as const,
      ),
    ),
  )
  const placed = await api(customer, '/orders', (v) => orderSchema.parse(v), {
    ...cartRequestSchema.parse({
      warehouseId: warehouse.id,
      lines: picks.map(({ presentation }) => ({
        presentationId: presentation.id,
        quantity: 1,
      })),
    }),
    fulfillment: 'delivery',
    delivery: {
      address: pin.address,
      references: 'E2E automático',
      phone: '7241234567',
      lat: pin.latitude,
      lng: pin.longitude,
    },
  })
  check(
    placed.status === 'Reservado' && placed.fulfillment === 'delivery',
    'El pedido no quedó Reservado a domicilio.',
  )
  check(
    placed.delivery?.status === 'Pendiente',
    'La entrega no quedó Pendiente.',
  )
  check(
    placed.delivery.deliveryDate === quote.deliveryDate,
    'La fecha del pedido no coincide con la cotización.',
  )
  check(
    placed.totalCents ===
      picks.reduce((s, p) => s + p.presentation.priceCents, 0) + quote.feeCents,
    'El total no es productos + envío.',
  )
  for (const { product, presentation } of picks) {
    const before = stockBefore.get(product.id)!
    const after = await stockOf(product.id, warehouse.id)
    check(
      after.reserved === before.reserved + presentation.factor,
      'El stock no quedó reservado.',
    )
  }
  ok(
    `Pedido ${placed.id.slice(0, 8)} Reservado por $${(placed.totalCents / 100).toFixed(2)}; stock reservado`,
  )

  // 4. Staff: review, ready, assign to the rider (OSRM optimizes the run).
  const rider = (
    await db
      .select({ id: riders.id, name: riders.name, userId: riders.userId })
      .from(riders)
      .innerJoin(user, eq(user.id, riders.userId))
      .where(eq(user.username, riderLogin))
  ).at(0)
  check(rider, `No existe el repartidor con usuario «${riderLogin}».`)
  await setDeliveryReady(staff, { orderId: placed.id, ready: true })
  const plan = await assignOrdersToRider(staff, {
    warehouseId: warehouse.id,
    date: placed.delivery.deliveryDate,
    riderId: rider.id,
    orderIds: [placed.id],
  })
  const [row] = await db
    .select()
    .from(orderDeliveries)
    .where(eq(orderDeliveries.orderId, placed.id))
  check(
    row.status === 'En camino' && row.riderId === rider.id,
    'El pedido no quedó En camino con el repartidor.',
  )
  ok(
    `Staff: pedido listo y asignado a ${rider.name} (plan ${plan.deliveryDate})`,
  )

  // 5. The day advances (dev helper) so the rider sees the run today.
  const advanced = await advanceDeliveryDay(warehouse.id)
  ok(
    `Día avanzado: ${advanced.plans} plan(es), ${advanced.orders} pedido(s) a hoy`,
  )

  // 6. Rider: login, today, mark delivered (twice: idempotent), offline-safe timestamp.
  const riderCookie = await login(riderLogin)
  const me = await api(riderCookie, '/rider/me', (v) => riderMeSchema.parse(v))
  const today = await api(riderCookie, '/rider/today', (v) =>
    riderTodaySchema.parse(v),
  )
  const stop = today.runs
    .flatMap((run) => run.stops)
    .find((s) => s.orderId === placed.id)
  check(stop, 'El repartidor no ve la parada en /rider/today.')
  check(
    stop.status === 'Pendiente' && today.active,
    'La parada debería estar Pendiente y la salida activa.',
  )
  check(
    stop.totalCents === placed.totalCents,
    'El total de la parada no coincide.',
  )
  const markId = randomUUID()
  const mark = {
    status: 'Entregado',
    markId,
    cashReportedCents: placed.totalCents,
    markedAt: new Date().toISOString(),
  }
  const marked = await api(
    riderCookie,
    `/rider/stops/${stop.id}/mark`,
    (v) => riderMarkStopResultSchema.parse(v),
    mark,
  )
  check(
    marked.status === 'Entregado' && !marked.settled && !marked.replayed,
    'La marca no quedó Entregado sin liquidar.',
  )
  const replay = await api(
    riderCookie,
    `/rider/stops/${stop.id}/mark`,
    (v) => riderMarkStopResultSchema.parse(v),
    mark,
  )
  check(replay.replayed, 'Reenviar la misma marca debe ser idempotente.')
  const after = await api(riderCookie, '/rider/today', (v) =>
    riderTodaySchema.parse(v),
  )
  check(
    after.runs.flatMap((run) => run.stops).find((s) => s.id === stop.id)
      ?.status === 'Entregado',
    'La parada no quedó Entregado en today.',
  )
  const [stillOpen] = await db
    .select({ status: orders.status })
    .from(orders)
    .where(eq(orders.id, placed.id))
  check(
    stillOpen.status === 'Reservado',
    'La marca del repartidor no debe cerrar el pedido ni mover caja/stock.',
  )
  ok(
    `Repartidor «${me.riderName}» marcó Entregado con $${(placed.totalCents / 100).toFixed(2)} (reintento idempotente); caja y stock aún sin mover`,
  )

  // 7. Staff settles the rider: cash into the drawer, stock out, order closed.
  let session = (
    await db
      .select()
      .from(cashSessions)
      .where(
        and(
          eq(cashSessions.warehouseId, warehouse.id),
          eq(cashSessions.status, 'open'),
        ),
      )
  ).at(0)
  if (!session) {
    await openCashSession(staff, {
      warehouseId: warehouse.id,
      openingCents: 100_000,
    })
    console.log('  (se abrió la caja del almacén para liquidar)')
    session = (
      await db
        .select()
        .from(cashSessions)
        .where(
          and(
            eq(cashSessions.warehouseId, warehouse.id),
            eq(cashSessions.status, 'open'),
          ),
        )
    )[0]
  }
  const settled = await settleRiderDeliveries(staff, {
    warehouseId: warehouse.id,
    riderId: rider.id,
  })
  check(
    settled.settled >= 1 && settled.remaining === 0,
    `La liquidación no cerró todo: ${JSON.stringify(settled)}`,
  )
  const [closed] = await db
    .select({ status: orders.status })
    .from(orders)
    .where(eq(orders.id, placed.id))
  check(closed.status === 'Recogido', 'El pedido no quedó cerrado (Recogido).')
  const sale = await db
    .select()
    .from(cashMovements)
    .where(
      and(eq(cashMovements.orderId, placed.id), eq(cashMovements.type, 'sale')),
    )
  check(
    sale.length === 1 &&
      sale[0].amountCents === placed.totalCents &&
      sale[0].sessionId === session.id,
    'No hay un único movimiento de caja por el total del pedido.',
  )
  for (const { product, presentation } of picks) {
    const before = stockBefore.get(product.id)!
    const now = await stockOf(product.id, warehouse.id)
    check(
      now.reserved === before.reserved &&
        now.onHand === before.onHand - presentation.factor,
      'El stock no salió del almacén.',
    )
  }
  const [{ ids }] = await db
    .select({ ids: sql<number>`count(*)::int` })
    .from(presentations)
    .where(
      inArray(
        presentations.id,
        picks.map((p) => p.presentation.id),
      ),
    )
  check(ids === picks.length, 'Presentaciones inesperadas.')
  ok(
    `Liquidación: ${settled.settled} entrega(s); pedido Recogido, caja +$${(placed.totalCents / 100).toFixed(2)}, stock descontado`,
  )

  // 8. The customer sees it delivered.
  const mine = await api(customer, '/orders', (v) => ordersSchema.parse(v))
  const seen = mine.find((order) => order.id === placed.id)
  check(
    seen?.status === 'Recogido' && seen.delivery?.status === 'Entregado',
    'El cliente no ve el pedido Entregado.',
  )
  ok('El cliente ve su pedido Entregado en la app')
  console.log('\nE2E de entregas: todo en orden.')
}

try {
  await main()
  process.exit(0)
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  console.error('\nE2E de entregas: FALLÓ.')
  process.exit(1)
}
