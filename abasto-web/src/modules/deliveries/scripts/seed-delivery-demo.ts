/**
 * DEV ONLY. Not imported by app code.
 * Usage: bun src/modules/deliveries/scripts/seed-delivery-demo.ts
 *
 * Prepares the local database to try Entregas: turns delivery on, makes sure
 * the warehouse "Centro" has coordinates and a distance ring, and places ~10
 * delivery orders (for the next delivery date) from Centro's customers around
 * Tejupilco, Luvianos, Temascaltepec, Amatepec and San Simón. Orders go through
 * the real placing service, so stock is held as in production. Safe to rerun:
 * addresses already seeded are skipped. With FRESH=1 they are placed again
 * (suffixed "· 2") for a clean Pedidos list; quantities then include 2 lines.
 */
import { and, asc, eq, gt, sql } from 'drizzle-orm'
import { db } from '#/db'
import { deliveryZones, orderDeliveries } from '#/modules/deliveries/db/schema'
import { placeDeliveryOrder } from '#/modules/deliveries/services/deliveries'
import { lots } from '#/modules/inventory/db/schema'
import { customers } from '#/modules/customers/db/schema'
import { orderSettings } from '#/modules/orders/db/schema'
import { presentations } from '#/modules/catalog/db/schema'
import { user } from '#/db/auth-schema'
import { warehouses } from '#/modules/warehouses/db/schema'

const WAREHOUSE = 'Centro'
const TEJUPILCO = { latitude: 18.906, longitude: -100.152 }

const places = [
  ['Calle Hidalgo 12, Tejupilco', 18.9062, -100.1521],
  ['Av. Juárez 45, Tejupilco', 18.9154, -100.1398],
  ['Calle Morelos 8, Luvianos', 18.9172, -100.2815],
  ['Plaza principal, Luvianos', 18.9042, -100.2594],
  ['Calle Independencia 30, Temascaltepec', 19.0431, -100.0436],
  ['Av. Hidalgo 101, Temascaltepec', 19.0398, -100.0517],
  ['Calle Reforma 5, Amatepec', 18.6735, -100.1841],
  ['Calle Juárez 22, Amatepec', 18.6812, -100.1763],
  ['Carretera a San Simón km 2', 19.0127, -100.2412],
  ['Calle Centro 3, San Simón de Guerrero', 18.9561, -100.0114],
] as const

const warehouse = (
  await db.select().from(warehouses).where(eq(warehouses.name, WAREHOUSE))
).at(0)
if (!warehouse) throw new Error(`No existe el almacén "${WAREHOUSE}".`)

await db
  .insert(orderSettings)
  .values({ id: 1, deliveryEnabled: true })
  .onConflictDoUpdate({
    target: orderSettings.id,
    set: { deliveryEnabled: true },
  })
if (warehouse.latitude === null || warehouse.longitude === null) {
  await db
    .update(warehouses)
    .set(TEJUPILCO)
    .where(eq(warehouses.id, warehouse.id))
}
const rings = await db
  .select({ id: deliveryZones.id })
  .from(deliveryZones)
  .where(eq(deliveryZones.warehouseId, warehouse.id))
if (!rings.length) {
  await db
    .insert(deliveryZones)
    .values({ warehouseId: warehouse.id, maxKm: 80, feeCents: 5000 })
}

const [owner] = await db
  .select({ id: user.id })
  .from(user)
  .where(eq(user.role, 'owner'))
  .limit(1)
const clients = await db
  .select()
  .from(customers)
  .where(
    and(eq(customers.warehouseId, warehouse.id), eq(customers.active, true)),
  )
  .orderBy(asc(customers.name))
if (!clients.length) throw new Error('Centro no tiene clientes activos.')

// Presentations with enough free stock in Centro.
const stocked = await db
  .select({ id: presentations.id })
  .from(presentations)
  .innerJoin(lots, eq(lots.productId, presentations.productId))
  .where(
    and(
      eq(lots.warehouseId, warehouse.id),
      eq(presentations.active, true),
      eq(presentations.factor, 1),
      gt(sql`${lots.onHand} - ${lots.reserved}`, 20),
    ),
  )
  .limit(10)
if (!stocked.length)
  throw new Error('Centro no tiene producto con existencias.')

const taken = new Set(
  (
    await db
      .select({ address: orderDeliveries.address })
      .from(orderDeliveries)
      .where(eq(orderDeliveries.references, 'Pedido de demostración'))
  ).map((row) => row.address),
)
const fresh = process.env.FRESH === '1'
let placed = 0
for (const [index, [baseAddress, latitude, longitude]] of places.entries()) {
  if (!fresh && taken.has(baseAddress)) continue
  const address = fresh ? `${baseAddress} · 2` : baseAddress
  const client = clients[index % clients.length]
  try {
    await placeDeliveryOrder(
      {
        userId: client.userId ?? owner.id,
        customerId: client.id,
        customerName: client.name,
      },
      {
        warehouseId: warehouse.id,
        lines: [
          {
            presentationId: stocked[index % stocked.length].id,
            quantity: 1 + (index % 3),
          },
          ...(fresh
            ? [
                {
                  presentationId: stocked[(index + 1) % stocked.length].id,
                  quantity: 2,
                },
              ]
            : []),
        ],
        delivery: {
          address,
          references: 'Pedido de demostración',
          phone: '7261234567',
          latitude,
          longitude,
        },
      },
    )
    placed += 1
  } catch (error) {
    console.error(`Pedido ${index + 1} (${address}):`, (error as Error).message)
  }
}
console.log(`Pedidos a domicilio creados: ${placed} de ${places.length}.`)
process.exit(0)
