import { beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { count, eq, sql } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { assertDevDatabase, runDevSeed } from '#/db/seed/dev-seed'
import type { SeedSummary } from '#/db/seed/seed'
import { resetDatabase } from '#/db/testing'
import type { AppError } from '#/lib/errors'
import { withoutStorageEnv } from '#/lib/storage/testing'
import { signIn, signInUsername } from '#/modules/access/lib/testing'
import { bootstrapOwner, requireActor } from '#/modules/access/services/access'
import type { Actor } from '#/modules/access/lib/policy'
import { customers } from '#/modules/customers/db/schema'
import { listBranches } from '#/modules/customers/services/branches'
import { addDays } from '#/modules/deliveries/lib/delivery-date'
import {
  listDeliveryOrders,
  listUnsettledDeliveries,
} from '#/modules/deliveries/services/delivery-orders'
import { listWarehouseIncidents } from '#/modules/incidents/services/incidents'
import { pushDevices } from '#/modules/notifications/db/schema'
import { businessDate } from '#/modules/orders/services/clock'
import { listRegistrations } from '#/modules/registrations/services/registrations'
import {
  getAssignment,
  listAssignments,
} from '#/modules/riders/services/assignment-reads'
import { requireRider } from '#/modules/riders/services/rider-access'
import {
  getLivePositions,
  listLiveRoutes,
} from '#/modules/riders/services/rider-live'
import { getRiderToday } from '#/modules/riders/services/rider-outing'
import { listAssignmentSales } from '#/modules/riders/services/rider-sales'
import { listRiders } from '#/modules/riders/services/riders'
import type { RoutingProvider } from '#/modules/routes/services/routing'
import { listBuyAgain } from '#/modules/store/services/buy-again'
import { listFeaturedProductIds } from '#/modules/store/services/featured'
import { requireCustomer } from '#/modules/store/services/store-access'
import { warehouses } from '#/modules/warehouses/db/schema'
import { createWarehouse } from '#/modules/warehouses/services/warehouses'

const SEED_TIMEOUT = 180_000
const password = 'abasto-2026'
const own = {
  name: 'Mi dueño',
  email: 'yo@negocio.mx',
  password: 'mi-clave-123',
}
const databaseUrl = process.env.DATABASE_URL!
const databaseName = new URL(databaseUrl).pathname.slice(1)

const path = (points: Array<{ latitude: number; longitude: number }>) => ({
  geometry: {
    type: 'LineString' as const,
    coordinates: points.map((p) => [p.longitude, p.latitude]),
  },
  distanceKm: 10,
  durationMin: 20,
})
/** Straight-line stand-in for OSRM. */
const fakeRouting: RoutingProvider = {
  optimize: async (start, points) => ({
    order: points.map((_, index) => index),
    ...path([start, ...points]),
  }),
  follow: async (start, points) => path([start, ...points]),
}

async function errorOf(run: () => unknown) {
  try {
    await run()
  } catch (error) {
    return error as AppError
  }
  throw new Error('expected an error')
}

const snapshot = async () => ({
  warehouses: await db.select().from(warehouses),
  users: (await db.select({ value: count() }).from(user))[0].value,
})

describe('dev seed guards', () => {
  let owner: Actor

  beforeEach(async () => {
    await resetDatabase(db)
    await bootstrapOwner(own)
    owner = await requireActor(await signIn(own.email, own.password))
    await createWarehouse(owner, { name: 'Basura' })
  })

  const refused = async (
    input: Partial<Parameters<typeof runDevSeed>[0]>,
  ): Promise<AppError> => {
    const before = await snapshot()
    const error = await errorOf(() =>
      runDevSeed({ databaseUrl, password, reset: databaseName, ...input }),
    )
    expect(await snapshot()).toEqual(before)
    return error
  }

  test('refuses production', async () => {
    const error = await refused({ nodeEnv: 'production' })
    expect(error.message).toBe('La seed no corre en producción.')
  })

  test('refuses a database that is not a development one', async () => {
    for (const url of [
      'postgresql://u:p@db.example.com/abasto',
      'postgresql://u:p@localhost/abasto_prod',
    ]) {
      const error = await refused({ databaseUrl: url })
      expect(error.code).toBe('forbidden')
      expect(error.message).toContain('no es de desarrollo')
    }
  })

  test('accepts names ending in dev or _test, and a local abasto', () => {
    for (const url of [
      'postgresql://u:p@db.example.com/abasto_dev',
      'postgresql://u:p@db.example.com/abasto_test',
      'postgresql://u:p@localhost/abasto',
      'postgresql://u:p@127.0.0.1:5432/abasto',
    ]) {
      expect(() => assertDevDatabase(url)).not.toThrow()
    }
  })

  test('refuses a URL that is not the connected database', async () => {
    const error = await refused({
      databaseUrl: 'postgresql://u:p@localhost/other_test',
      reset: 'other_test',
    })
    expect(error.code).toBe('conflict')
  })

  test('without --reset refuses a database with data', async () => {
    const error = await refused({ reset: undefined })
    expect(error.message).toBe(
      `La base ya tiene datos. No se cambió nada; para reiniciarla usa --reset ${databaseName}.`,
    )
  })

  test('refuses --reset with another name', async () => {
    const error = await refused({ reset: 'abasto' })
    expect(error.code).toBe('invalid')
    expect(error.message).toContain('nombre exacto')
  })
})

describe('full dev seed after a reset', () => {
  let summary: SeedSummary
  let owner: Actor
  const ids: Record<string, string> = {}
  const today = businessDate()
  const migrations = async () =>
    (
      await db.execute(
        sql`select count(*)::int as value from drizzle.__drizzle_migrations`,
      )
    ).rows[0].value
  let migrationsBefore: unknown

  const rider = async (username: string) =>
    requireRider(await signInUsername(username, password))

  beforeAll(async () => {
    await resetDatabase(db)
    await bootstrapOwner(own)
    await createWarehouse(
      await requireActor(await signIn(own.email, own.password)),
      { name: 'Basura' },
    )
    migrationsBefore = await migrations()
    summary = await runDevSeed({
      databaseUrl,
      password,
      reset: databaseName,
      provider: fakeRouting,
    })
    owner = await requireActor(await signIn(own.email, own.password))
    for (const row of await db.select().from(warehouses)) ids[row.name] = row.id
  }, SEED_TIMEOUT)

  test('keeps the owner login and migrations, drops the rest', async () => {
    expect(owner.role).toBe('owner')
    expect(Object.keys(ids).sort()).toEqual(['Arcelia', 'Tejupilco'])
    expect(await migrations()).toEqual(migrationsBefore)
    expect(summary.users.find((u) => u.role === 'Dueño')?.password).toBeNull()
    expect(summary.demo.notes.join('\n')).not.toContain('sin crear')
    expect(await db.select().from(pushDevices)).toHaveLength(0)
  })

  test('every listed app login signs in', async () => {
    const apps = summary.demo.logins.filter((l) => l.surface !== 'Consola web')
    expect(apps.map((l) => l.user)).toEqual(
      expect.arrayContaining(['donpepe', 'lupita', 'carlos', 'juan']),
    )
    for (const login of apps) {
      const headers = await signInUsername(login.user, login.password)
      if (login.surface === 'App de repartidor') await requireRider(headers)
      else await requireCustomer(headers)
    }
  })

  test('shops have their branches, readable without S3', async () => {
    await withoutStorageEnv(async () => {
      for (const [name, total] of [
        ['Abarrotes Don Pepe', 3],
        ['Abarrotes Luvianos', 2],
        ['Cremería Los Pinos', 2],
      ] as const) {
        const [customer] = await db
          .select({ id: customers.id })
          .from(customers)
          .where(eq(customers.name, name))
        const branches = await listBranches(customer.id)
        expect(branches).toHaveLength(total)
        const bare = branches.filter((b) => !b.photoUrl && !b.point)
        expect(bare).toHaveLength(name === 'Abarrotes Don Pepe' ? 1 : 0)
        for (const branch of branches.filter((b) => !bare.includes(b))) {
          expect(branch.photoUrl).toStartWith('https://')
          expect(branch.point).not.toBeNull()
          expect(branch.hours).not.toBe('')
        }
      }
    })
  })

  test('riders have phones and carlos joins Tejupilco', async () => {
    const team = await listRiders(owner, { warehouseId: ids.Tejupilco })
    expect(team.map((r) => r.name)).toEqual([
      'Carlos Demo',
      'Juan Demo',
      'Rosa Demo',
    ])
    const all = [
      ...team,
      ...(await listRiders(owner, { warehouseId: ids.Arcelia })),
    ]
    for (const row of all) expect(row.phone).toMatch(/^\d{10}$/)
  })

  test('yesterday is settled with one stop rescheduled', async () => {
    const rows = await listDeliveryOrders(owner, {
      warehouseId: ids.Tejupilco,
      date: addDays(today, -1),
    })
    const stops = rows.flatMap((row) => (row.stop ? [row.stop] : []))
    const delivered = stops.filter((s) => s.status === 'Entregado')
    expect(delivered).toHaveLength(2)
    for (const stop of delivered) expect(stop.settledAt).not.toBeNull()
    expect(
      stops.filter((s) => s.status === 'No entregado').map((s) => s.resolution),
    ).toEqual(['Reprogramado'])
  })

  test('today has outings in progress and not started', async () => {
    const statuses = async (username: string) =>
      (await getRiderToday(await rider(username))).runs
        .filter((run) => run.date === today)
        .flatMap((run) => run.stops.map((stop) => stop.status))
        .sort()
    expect(await statuses('juan')).toEqual([
      'Entregado',
      'Pendiente',
      'Pendiente',
      'Pendiente',
    ])
    expect(await statuses('rosa')).toEqual(['Pendiente', 'Pendiente'])
    expect(await statuses('pedro')).toEqual([
      'Pendiente',
      'Pendiente',
      'Pendiente',
    ])
    const juan = await rider('juan')
    expect(
      (
        await listUnsettledDeliveries(owner, { warehouseId: ids.Tejupilco })
      ).map((row) => [row.riderId, row.stops]),
    ).toEqual([[juan.riderId, 1]])
    const [position] = await getLivePositions(owner, {
      warehouseId: ids.Tejupilco,
      riderIds: [juan.riderId],
    })
    expect(Date.now() - position.recordedAt.getTime()).toBeLessThan(600_000)
  })

  test('tomorrow has orders to review and ready ones without rider', async () => {
    const waiting = (
      await listDeliveryOrders(owner, {
        warehouseId: ids.Tejupilco,
        date: addDays(today, 1),
      })
    ).filter((row) => !row.riderId)
    expect(waiting.filter((r) => !r.readyAt).length).toBeGreaterThanOrEqual(2)
    expect(waiting.filter((r) => r.readyAt).length).toBeGreaterThanOrEqual(2)
  })

  test('carlos sells on the road after a settled load with waste', async () => {
    const carlos = await rider('carlos')
    const loads = await listAssignments(owner, { warehouseId: ids.Tejupilco })
    expect(loads.map((l) => l.status).sort()).toEqual(['En ruta', 'Liquidada'])
    const open = loads.find((l) => l.status === 'En ruta')!
    const sales = await listAssignmentSales(db, open.id)
    expect(sales.map((s) => s.customerId !== null).sort()).toEqual([
      false,
      true,
    ])
    const settled = await getAssignment(
      owner,
      loads.find((l) => l.status === 'Liquidada')!.id,
    )
    expect(settled.differenceCents).toBe(0)
    expect(JSON.stringify(settled.lines)).toMatch(/"scrap\w*":2/)
    const [live] = await listLiveRoutes(owner, { warehouseId: ids.Tejupilco })
    expect(live.route?.points.filter((p) => p.visited)).toHaveLength(1)
    const positions = await getLivePositions(owner, {
      warehouseId: ids.Tejupilco,
      riderIds: [carlos.riderId],
    })
    expect(positions).toHaveLength(1)
  })

  test('registration requests and incidents cover every state', async () => {
    await withoutStorageEnv(async () => {
      const states = async (warehouseId: string) =>
        (await listRegistrations(owner, warehouseId))
          .map((r) => r.status)
          .sort()
      expect(await states(ids.Tejupilco)).toEqual([
        'Aprobada',
        'Pendiente',
        'Pendiente',
        'Rechazada',
      ])
      expect(await states(ids.Arcelia)).toEqual(['Pendiente'])
      const north = await listWarehouseIncidents(owner, ids.Tejupilco)
      expect(north.map((i) => i.status)).toEqual([
        'Abierta',
        'Abierta',
        'Resuelta',
      ])
      const south = await listWarehouseIncidents(owner, ids.Arcelia)
      expect(south.map((i) => i.status)).toEqual(['Abierta'])
      for (const row of [...north, ...south]) {
        expect(row.photoUrl).toStartWith('https://')
      }
    })
  })

  test('customers with access have featured and buy-again data', async () => {
    for (const warehouseId of Object.values(ids)) {
      expect(
        (await listFeaturedProductIds(warehouseId)).length,
      ).toBeGreaterThan(0)
    }
    for (const login of summary.demo.logins) {
      if (login.surface !== 'App de clientes') continue
      const shopper = await requireCustomer(
        await signInUsername(login.user, login.password),
      )
      const bought = await listBuyAgain(shopper, ids[login.warehouse])
      expect(bought.length).toBeGreaterThan(0)
    }
  })
})
