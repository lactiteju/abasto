/**
 * Store accounts for a closed customer base: there is no sign-up. The owner
 * creates a `customer` user for an existing customer and hands the
 * credentials over; that account only ever reaches the store.
 */
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { auth } from '#/lib/auth'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { visibleEmail } from '#/modules/access/lib/username'
import {
  deleteAccount,
  resetAccountPassword,
  setAccountDisabled,
} from '#/modules/access/services/accounts'
import type { PreparedUser } from '#/modules/access/services/access'
import {
  hashPassword,
  insertUser,
  prepareUser,
} from '#/modules/access/services/access'
import { customers } from '#/modules/customers/db/schema'
import { registrationRequests } from '#/modules/registrations/db/schema'
import { getObjectStorage } from '#/lib/storage/object-storage'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import { customerNotFound } from '#/modules/customers/services/customers'

/** The signed-in store customer behind a request. */
export type StoreCustomer = {
  userId: string
  customerId: string
  customerName: string
}

export const customerSignInMessage = 'Inicia sesión con tu cuenta de cliente.'
const inactiveMessage = 'Tu cuenta no está activa. Comunícate con el almacén.'
const noAccessMessage = 'Este cliente aún no tiene acceso a la tienda.'

/** Loads the active customer behind the request's session, or throws. */
export async function requireCustomer(
  headers: Headers,
): Promise<StoreCustomer> {
  const current = await auth.api.getSession({ headers })
  if (!current) throw new AppError('unauthorized', customerSignInMessage)
  const row = (
    await db
      .select({
        role: user.role,
        customerId: customers.id,
        customerName: customers.name,
        active: customers.active,
        disabled: user.disabled,
      })
      .from(user)
      .innerJoin(customers, eq(customers.userId, user.id))
      .where(eq(user.id, current.user.id))
  ).at(0)
  if (!row || row.role !== 'customer') {
    throw new AppError('unauthorized', customerSignInMessage)
  }
  if (!row.active || row.disabled)
    throw new AppError('forbidden', inactiveMessage)
  return {
    userId: current.user.id,
    customerId: row.customerId,
    customerName: row.customerName,
  }
}

/**
 * What the warehouse keeps to reach this customer; staff notes stay out. The
 * facade photo of the registration goes with the address it was sent for (or
 * the only one, when that address was edited later).
 */
export async function getCustomerContact(
  customerId: string,
  storage: () => Pick<ObjectStorage, 'publicUrl'> = getObjectStorage,
) {
  const [row] = await db
    .select({
      contact: customers.contact,
      phone: customers.phone,
      addresses: customers.addresses,
    })
    .from(customers)
    .where(eq(customers.id, customerId))
  const facade = (
    await db
      .select({
        address: registrationRequests.address,
        photoKey: registrationRequests.photoKey,
      })
      .from(registrationRequests)
      .where(eq(registrationRequests.customerId, customerId))
      .limit(1)
  ).at(0)
  const { addresses, ...contact } = row
  const hasFacade = (address: string) =>
    address === facade?.address || addresses.length === 1
  return {
    ...contact,
    locations: addresses.map((address) => ({
      address,
      photoUrl:
        facade && hasFacade(address)
          ? storage().publicUrl(facade.photoKey)
          : null,
    })),
  }
}

export type StoreAccess = {
  username: string | null
  /** Null when the account only has an internal placeholder email. */
  email: string | null
  disabled: boolean
}

/** Store sign-in of a customer, or null when it has no access yet. */
export async function getStoreAccess(
  actor: Actor,
  customerId: string,
): Promise<StoreAccess | null> {
  authorize(actor, 'customers.manage')
  const row = (
    await db
      .select({
        username: user.username,
        email: user.email,
        disabled: user.disabled,
      })
      .from(customers)
      .innerJoin(user, eq(user.id, customers.userId))
      .where(eq(customers.id, customerId))
  ).at(0)
  return row ? { ...row, email: visibleEmail(row.email) } : null
}

/** Creates the customer's store account. One account per customer. */
export async function grantStoreAccess(
  actor: Actor,
  input: {
    customerId: string
    password: string
    username?: string
    email?: string
  },
): Promise<{ username: string | null; email: string | null }> {
  authorize(actor, 'customers.manage')
  const target = (
    await db
      .select({ name: customers.name })
      .from(customers)
      .where(eq(customers.id, input.customerId))
  ).at(0)
  if (!target) throw customerNotFound()
  const prepared = await prepareUser(
    {
      name: target.name,
      username: input.username,
      email: input.email,
      password: input.password,
    },
    'customer',
  )
  return db.transaction((tx) =>
    attachStoreLogin(tx, input.customerId, prepared),
  )
}

/**
 * Creates the login of a customer inside `tx` (locks the customer row, one
 * account per customer). Also used when a registration request is approved.
 */
export async function attachStoreLogin(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  customerId: string,
  prepared: PreparedUser,
): Promise<{ username: string | null; email: string | null }> {
  const locked = (
    await tx
      .select({ userId: customers.userId })
      .from(customers)
      .where(eq(customers.id, customerId))
      .for('update')
  ).at(0)
  if (!locked) throw customerNotFound()
  if (locked.userId) {
    throw new AppError('conflict', 'Este cliente ya tiene acceso a la tienda.')
  }
  const created = await insertUser(tx, prepared)
  await tx
    .update(customers)
    .set({ userId: created.id })
    .where(eq(customers.id, customerId))
  return { username: created.username, email: visibleEmail(created.email) }
}

/** Sets a new store password and signs the customer out everywhere. */
export async function setStoreAccessPassword(
  actor: Actor,
  input: { customerId: string; password: string },
): Promise<void> {
  authorize(actor, 'customers.manage')
  const target = (
    await db
      .select({ userId: customers.userId })
      .from(customers)
      .where(eq(customers.id, input.customerId))
  ).at(0)
  if (!target) throw customerNotFound()
  if (!target.userId) throw new AppError('not_found', noAccessMessage)
  const passwordHash = await hashPassword(input.password)
  await resetAccountPassword(target.userId, passwordHash)
}

/** The customer's account user id, or throws when there is no access. */
async function requireAccessUserId(customerId: string) {
  const target = (
    await db
      .select({ userId: customers.userId })
      .from(customers)
      .where(eq(customers.id, customerId))
  ).at(0)
  if (!target) throw customerNotFound()
  if (!target.userId) throw new AppError('not_found', noAccessMessage)
  return target.userId
}

/** Deactivates or reactivates the store login; deactivating signs them out. */
export async function setStoreAccessDisabled(
  actor: Actor,
  input: { customerId: string; disabled: boolean },
): Promise<void> {
  authorize(actor, 'customers.manage')
  const userId = await requireAccessUserId(input.customerId)
  await setAccountDisabled(userId, input.disabled)
}

/**
 * Removes the store login. Only possible while nothing references the
 * account (e.g. no reservations made with it); otherwise deactivate it.
 */
export async function deleteStoreAccess(
  actor: Actor,
  input: { customerId: string },
): Promise<void> {
  authorize(actor, 'customers.manage')
  const userId = await requireAccessUserId(input.customerId)
  await deleteAccount(userId, async (tx) => {
    await tx
      .update(customers)
      .set({ userId: null })
      .where(eq(customers.id, input.customerId))
  })
}
