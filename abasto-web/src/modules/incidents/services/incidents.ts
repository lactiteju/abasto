/**
 * Incidents: a customer reports damaged, missing or wrong product on a picked
 * up order the same day. The warehouse resolves each one with a replacement
 * or a record-only note. No credit, refund or discount ever comes out of
 * here, and a replacement does not move stock: the counter handles it by hand.
 */
import { and, desc, eq, sql } from 'drizzle-orm'
import { incidentFieldsSchema } from '@abasto/store-contracts'
import { db } from '#/db'
import { isUniqueViolation } from '#/db/errors'
import { notifyIncidentResolved } from '#/modules/notifications/services/events'
import { flushPushSoon } from '#/modules/notifications/services/outbox'
import { AppError } from '#/lib/errors'
import { validateImage } from '#/lib/storage/image-rules'
import { getObjectStorage } from '#/lib/storage/object-storage'
import { resolvePhotoUrl } from '#/lib/storage/photo-url'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { presentations, products } from '#/modules/catalog/db/schema'
import { customers } from '#/modules/customers/db/schema'
import { incidents } from '#/modules/incidents/db/schema'
import type {
  IncidentResolution,
  IncidentType,
} from '#/modules/incidents/db/schema'
import { incidentResolutions } from '#/modules/incidents/db/schema'
import { orderLines, orders } from '#/modules/orders/db/schema'
import { businessDate, now } from '#/modules/orders/services/clock'
import type { StoreCustomer } from '#/modules/store/services/store-access'

export type IncidentStatus = 'Abierta' | 'Resuelta'

export type IncidentView = {
  id: string
  orderId: string
  lineId: string
  productName: string
  presentationName: string
  type: IncidentType
  quantity: number
  description: string
  status: IncidentStatus
  resolution: IncidentResolution | null
  note: string | null
  createdAt: Date
  resolvedAt: Date | null
}

const notFound = () =>
  new AppError('not_found', 'No encontramos esa incidencia.')

const viewColumns = {
  id: incidents.id,
  orderId: incidents.orderId,
  lineId: incidents.orderLineId,
  productName: products.name,
  presentationName: presentations.name,
  type: incidents.type,
  quantity: incidents.quantity,
  description: incidents.description,
  status: sql<IncidentStatus>`${incidents.status}`,
  resolution: incidents.resolution,
  note: incidents.resolutionNote,
  createdAt: incidents.createdAt,
  resolvedAt: incidents.resolvedAt,
}

const viewQuery = () =>
  db
    .select(viewColumns)
    .from(incidents)
    .innerJoin(products, eq(products.id, incidents.productId))
    .innerJoin(presentations, eq(presentations.id, incidents.presentationId))

/**
 * Records an incident on one of the customer's own picked-up order lines.
 * Rules: order is Recogido, today (business time zone) is the pickup day,
 * quantity within the line, and no other open incident on that line.
 */
export async function createIncident(
  customer: StoreCustomer,
  orderId: string,
  input: unknown,
  photo: Uint8Array,
  storage: ObjectStorage = getObjectStorage(),
): Promise<IncidentView> {
  const parsed = incidentFieldsSchema.safeParse(input)
  if (!parsed.success) {
    throw new AppError('invalid', 'Revisa los datos e intenta de nuevo.')
  }
  const fields = parsed.data
  const kind = validateImage(photo)

  const line = (
    await db
      .select({
        orderStatus: orders.status,
        closedAt: orders.closedAt,
        customerId: orders.customerId,
        warehouseId: orders.warehouseId,
        productId: orderLines.productId,
        presentationId: orderLines.presentationId,
        quantity: orderLines.quantity,
      })
      .from(orderLines)
      .innerJoin(orders, eq(orders.id, orderLines.orderId))
      .where(and(eq(orderLines.id, fields.lineId), eq(orders.id, orderId)))
  ).at(0)
  // Another customer's order reads exactly like a missing one.
  if (!line || line.customerId !== customer.customerId) {
    throw new AppError('not_found', 'No encontramos ese pedido.')
  }
  if (line.orderStatus !== 'Recogido' || !line.closedAt) {
    throw new AppError(
      'conflict',
      'Sólo puedes reportar una incidencia de un pedido que ya recogiste.',
    )
  }
  if (businessDate(line.closedAt) !== businessDate()) {
    throw new AppError(
      'conflict',
      'El plazo terminó: sólo puedes reportar el mismo día de la recolección. Acude al almacén.',
    )
  }
  if (fields.quantity > line.quantity) {
    throw new AppError(
      'invalid',
      `La cantidad no puede ser mayor a la del pedido (${line.quantity}).`,
    )
  }
  const openLine = await db
    .select({ id: incidents.id })
    .from(incidents)
    .where(
      and(
        eq(incidents.orderLineId, fields.lineId),
        eq(incidents.status, 'Abierta'),
      ),
    )
    .limit(1)
  if (openLine.length) throw alreadyOpen()

  const key = `incidents/${crypto.randomUUID()}.${kind.extension}`
  await storage.put(key, photo, kind.contentType)
  try {
    const [created] = await db
      .insert(incidents)
      .values({
        orderId,
        orderLineId: fields.lineId,
        productId: line.productId,
        presentationId: line.presentationId,
        warehouseId: line.warehouseId,
        customerId: customer.customerId,
        type: fields.type,
        quantity: fields.quantity,
        description: fields.description,
        photoKey: key,
        createdAt: now(),
      })
      .returning({ id: incidents.id })
    return await requireView(created.id)
  } catch (error) {
    await storage.delete(key).catch(() => undefined)
    if (isUniqueViolation(error)) throw alreadyOpen()
    throw error
  }
}

const alreadyOpen = () =>
  new AppError('conflict', 'Ya hay una incidencia abierta para este producto.')

async function requireView(id: string): Promise<IncidentView> {
  const row = (await viewQuery().where(eq(incidents.id, id))).at(0)
  if (!row) throw notFound()
  return row
}

/** The customer's own incidents, newest first. */
export async function listMyIncidents(
  customer: StoreCustomer,
): Promise<Array<IncidentView>> {
  return viewQuery()
    .where(eq(incidents.customerId, customer.customerId))
    .orderBy(desc(incidents.createdAt), desc(incidents.id))
}

export type WarehouseIncident = IncidentView & {
  customerName: string
  photoUrl: string
}

/** Incidents of one warehouse, open first then newest. Owner or its manager. */
export async function listWarehouseIncidents(
  actor: Actor,
  warehouseId: string,
  storage?: Pick<ObjectStorage, 'publicUrl'>,
): Promise<Array<WarehouseIncident>> {
  authorize(actor, 'warehouse.operate', warehouseId)
  const rows = await db
    .select({
      ...viewColumns,
      customerName: customers.name,
      photoKey: incidents.photoKey,
    })
    .from(incidents)
    .innerJoin(products, eq(products.id, incidents.productId))
    .innerJoin(presentations, eq(presentations.id, incidents.presentationId))
    .innerJoin(customers, eq(customers.id, incidents.customerId))
    .where(eq(incidents.warehouseId, warehouseId))
    .orderBy(
      sql`(${incidents.status} = 'Abierta') desc`,
      desc(incidents.createdAt),
    )
  return rows.map(({ photoKey, ...row }) => ({
    ...row,
    photoUrl: resolvePhotoUrl(photoKey, storage),
  }))
}

/** Closes an open incident with Reposición or Solo registro and a note. */
export async function resolveIncident(
  actor: Actor,
  id: string,
  input: { resolution: string; note: string },
): Promise<void> {
  const incident = (
    await db
      .select({
        warehouseId: incidents.warehouseId,
        customerId: incidents.customerId,
        orderId: incidents.orderId,
      })
      .from(incidents)
      .where(eq(incidents.id, id))
  ).at(0)
  if (!incident) throw notFound()
  authorize(actor, 'warehouse.operate', incident.warehouseId)
  const resolution = incidentResolutions.find((r) => r === input.resolution)
  if (!resolution) throw new AppError('invalid', 'Elige cómo se resuelve.')
  const note = input.note.trim()
  if (note.length > 300) {
    throw new AppError('invalid', 'La nota debe tener 300 caracteres o menos.')
  }
  await db.transaction(async (tx) => {
    const updated = await tx
      .update(incidents)
      .set({
        status: 'Resuelta',
        resolution,
        resolutionNote: note || null,
        resolvedBy: actor.userId,
        resolvedAt: now(),
      })
      .where(and(eq(incidents.id, id), eq(incidents.status, 'Abierta')))
      .returning({ id: incidents.id })
    if (!updated.length) {
      throw new AppError('conflict', 'Esta incidencia ya fue resuelta.')
    }
    await notifyIncidentResolved(tx, { id, ...incident })
  })
  flushPushSoon()
}
