/**
 * Registration requests: a business asks from the app to buy at one
 * warehouse. The owner or that warehouse's manager approves (creating the
 * customer and its store login) or rejects with a reason.
 */
import { and, asc, desc, eq, sql } from 'drizzle-orm'
import { registrationFieldsSchema } from '@abasto/store-contracts'
import { db } from '#/db'
import { isUniqueViolation } from '#/db/errors'
import { isExpoPushToken } from '#/lib/push/expo-push'
import { attachRegistrationDevice } from '#/modules/notifications/services/devices'
import { notifyRegistrationApproved } from '#/modules/notifications/services/events'
import { flushPushSoon } from '#/modules/notifications/services/outbox'
import { AppError } from '#/lib/errors'
import { validateImage } from '#/lib/storage/image-rules'
import { getObjectStorage } from '#/lib/storage/object-storage'
import { resolvePhotoUrl } from '#/lib/storage/photo-url'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import { authorize, can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { prepareUser } from '#/modules/access/services/access'
import { oneLine } from '#/modules/customers/lib/one-line'
import { customerBranches, customers } from '#/modules/customers/db/schema'
import { registrationRequests } from '#/modules/registrations/db/schema'
import { attachStoreLogin } from '#/modules/store/services/store-access'
import { warehouses } from '#/modules/warehouses/db/schema'

export type RegistrationRequest = typeof registrationRequests.$inferSelect
export type RegistrationStatus = 'Pendiente' | 'Aprobada' | 'Rechazada'

const invalidMessage = 'Revisa los datos e intenta de nuevo.'
const notFound = () =>
  new AppError('not_found', 'No encontramos esa solicitud de registro.')
const duplicatePending = () =>
  new AppError(
    'conflict',
    'Ya hay una solicitud pendiente con ese teléfono o correo para este almacén.',
  )
const alreadyReviewed = () =>
  new AppError('conflict', 'Esta solicitud ya fue revisada.')

export type RegistrationView = {
  id: string
  status: RegistrationStatus
  businessName: string
  warehouseName: string
  reason: string | null
  createdAt: Date
  reviewedAt: Date | null
}

const viewColumns = {
  id: registrationRequests.id,
  status: sql<RegistrationStatus>`${registrationRequests.status}`,
  businessName: registrationRequests.businessName,
  warehouseName: warehouses.name,
  reason: registrationRequests.reason,
  createdAt: registrationRequests.createdAt,
  reviewedAt: registrationRequests.reviewedAt,
}

/** Public: warehouses a business can ask to buy from. */
export async function listRegistrationWarehouses() {
  return db
    .select({ id: warehouses.id, name: warehouses.name })
    .from(warehouses)
    .orderBy(asc(warehouses.name))
}

/** Public: validates, stores the facade photo and records a pending request. */
export async function submitRegistration(
  input: unknown,
  photo: Uint8Array,
  storage: ObjectStorage = getObjectStorage(),
): Promise<RegistrationView> {
  const parsed = registrationFieldsSchema.safeParse(input)
  if (!parsed.success) {
    throw new AppError(
      'invalid',
      parsed.error.issues[0]?.message ?? invalidMessage,
    )
  }
  const { pushToken: rawToken, pushPlatform, ...fields } = parsed.data
  // A bad token never blocks signing up; the app just won't get pushes.
  const pushToken = rawToken && isExpoPushToken(rawToken) ? rawToken : null
  const kind = validateImage(photo)
  const warehouse = (
    await db
      .select({ id: warehouses.id })
      .from(warehouses)
      .where(eq(warehouses.id, fields.warehouseId))
  ).at(0)
  if (!warehouse) throw new AppError('invalid', 'Elige un almacén válido.')
  const pending = await db
    .select({ id: registrationRequests.id })
    .from(registrationRequests)
    .where(
      and(
        eq(registrationRequests.warehouseId, fields.warehouseId),
        eq(registrationRequests.status, 'Pendiente'),
        sql`(lower(${registrationRequests.email}) = ${fields.email} or ${registrationRequests.phone} = ${fields.phone})`,
      ),
    )
    .limit(1)
  if (pending.length) throw duplicatePending()

  const key = `registrations/${crypto.randomUUID()}.${kind.extension}`
  await storage.put(key, photo, kind.contentType)
  try {
    const [created] = await db
      .insert(registrationRequests)
      .values({ ...fields, pushToken, photoKey: key })
      .returning({ id: registrationRequests.id })
    if (pushToken)
      await attachRegistrationDevice(
        created.id,
        pushToken,
        pushPlatform ?? 'android',
      )
    return await requireView(created.id)
  } catch (error) {
    await storage.delete(key).catch(() => undefined)
    if (isUniqueViolation(error)) throw duplicatePending()
    throw error
  }
}

async function requireView(id: string): Promise<RegistrationView> {
  const row = (
    await db
      .select(viewColumns)
      .from(registrationRequests)
      .innerJoin(
        warehouses,
        eq(warehouses.id, registrationRequests.warehouseId),
      )
      .where(eq(registrationRequests.id, id))
  ).at(0)
  if (!row) throw notFound()
  return row
}

/** Public: status of one request; the unguessable id is the credential. */
export const getRegistrationStatus = requireView

export type RegistrationDetail = RegistrationView & {
  contactName: string
  phone: string
  email: string
  address: string
  photoUrl: string
}

/** Requests of one warehouse (pending first, then newest). Owner or its manager. */
export async function listRegistrations(
  actor: Actor,
  warehouseId: string,
  storage?: Pick<ObjectStorage, 'publicUrl'>,
): Promise<Array<RegistrationDetail>> {
  authorize(actor, 'warehouse.operate', warehouseId)
  const rows = await db
    .select({
      ...viewColumns,
      contactName: registrationRequests.contactName,
      phone: registrationRequests.phone,
      email: registrationRequests.email,
      address: registrationRequests.address,
      photoKey: registrationRequests.photoKey,
    })
    .from(registrationRequests)
    .innerJoin(warehouses, eq(warehouses.id, registrationRequests.warehouseId))
    .where(eq(registrationRequests.warehouseId, warehouseId))
    .orderBy(
      sql`(${registrationRequests.status} = 'Pendiente') desc`,
      desc(registrationRequests.createdAt),
    )
  return rows.map(({ photoKey, ...row }) => ({
    ...row,
    photoUrl: resolvePhotoUrl(photoKey, storage),
  }))
}

/** Loads a pending request and checks the actor operates its warehouse. */
async function authorizedRequest(actor: Actor, id: string) {
  const request = (
    await db
      .select()
      .from(registrationRequests)
      .where(eq(registrationRequests.id, id))
  ).at(0)
  if (!request) throw notFound()
  if (!can(actor, 'warehouse.operate', request.warehouseId)) throw notFound()
  return request
}

export type ApproveInput = {
  username: string
  password: string
  /** Defaults to the business name; useful when that name is already taken. */
  customerName?: string
}

/** Creates the customer in the request's warehouse plus its store login. */
export async function approveRegistration(
  actor: Actor,
  id: string,
  input: ApproveInput,
): Promise<{ customerId: string; username: string | null }> {
  const request = await authorizedRequest(actor, id)
  if (request.status !== 'Pendiente') throw alreadyReviewed()
  const name = (input.customerName ?? request.businessName).trim()
  if (!name) throw new AppError('invalid', 'Escribe el nombre del cliente.')
  const prepared = await prepareUser(
    { name, username: input.username, password: input.password },
    'customer',
  )
  const approved = await db.transaction(async (tx) => {
    const locked = (
      await tx
        .select({ status: registrationRequests.status })
        .from(registrationRequests)
        .where(eq(registrationRequests.id, id))
        .for('update')
    ).at(0)
    if (locked?.status !== 'Pendiente') throw alreadyReviewed()
    let customerId: string
    try {
      const [created] = await tx
        .insert(customers)
        .values({
          name,
          contact: request.contactName,
          phone: request.phone,
          addresses: [oneLine(request.address)],
          notes: `Correo: ${request.email}`,
          warehouseId: request.warehouseId,
        })
        .returning({ id: customers.id })
      customerId = created.id
      await tx.insert(customerBranches).values({
        customerId,
        name,
        address: oneLine(request.address),
        photoKey: request.photoKey,
        position: 0,
      })
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(
          'conflict',
          'Ya existe un cliente con ese nombre. Cambia el nombre del cliente para aprobar.',
        )
      }
      throw error
    }
    const login = await attachStoreLogin(tx, customerId, prepared)
    await notifyRegistrationApproved(tx, id)
    await tx
      .update(registrationRequests)
      .set({
        status: 'Aprobada',
        reviewedBy: actor.userId,
        reviewedAt: new Date(),
        customerId,
        reason: null,
      })
      .where(eq(registrationRequests.id, id))
    return { customerId, username: login.username }
  })
  flushPushSoon()
  return approved
}

/** Rejects a pending request with a reason the applicant will read. */
export async function rejectRegistration(
  actor: Actor,
  id: string,
  reason: string,
): Promise<void> {
  const request = await authorizedRequest(actor, id)
  const text = reason.trim()
  if (!text) throw new AppError('invalid', 'Escribe el motivo del rechazo.')
  if (text.length > 300) {
    throw new AppError(
      'invalid',
      'El motivo debe tener 300 caracteres o menos.',
    )
  }
  const updated = await db
    .update(registrationRequests)
    .set({
      status: 'Rechazada',
      reason: text,
      reviewedBy: actor.userId,
      reviewedAt: new Date(),
    })
    .where(
      and(
        eq(registrationRequests.id, request.id),
        eq(registrationRequests.status, 'Pendiente'),
      ),
    )
    .returning({ id: registrationRequests.id })
  if (!updated.length) throw alreadyReviewed()
}
