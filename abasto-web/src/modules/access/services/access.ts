import { and, asc, eq, ne, sql } from 'drizzle-orm'
import { db } from '#/db'
import { account, user } from '#/db/auth-schema'
import type { UserRole } from '#/db/auth-schema'
import { isForeignKeyViolation, isUniqueViolation } from '#/db/errors'
import { auth, minPasswordLength } from '#/lib/auth'
import { AppError } from '#/lib/errors'
import { warehouseAssignments } from '#/modules/access/db/schema'
import type { WarehouseRole } from '#/modules/access/db/schema'
import { newUserProblems } from '#/modules/access/lib/new-user'
import {
  internalEmail,
  normalizeUsername,
  usernameProblem,
  visibleEmail,
} from '#/modules/access/lib/username'
import {
  deleteAccount,
  resetAccountPassword,
  setAccountDisabled,
} from '#/modules/access/services/accounts'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { warehouses } from '#/modules/warehouses/db/schema'

export type Executor = Pick<typeof db, 'select' | 'insert'>

export type NewUserInput = {
  name: string
  password: string
  /** Sign-in name; when given the email is an internal placeholder. */
  username?: string
  /** Real email, used when no username is given (the owner). */
  email?: string
}

export const customerOnlyMessage = 'Esta cuenta solo tiene acceso a la tienda.'
export const riderOnlyMessage = 'Esta cuenta solo tiene acceso a la app de reparto.'
export const accountDisabledMessage =
  'Tu cuenta está desactivada. Comunícate con el dueño.'

/** Loads the actor behind the request's session cookie. */
export async function requireActor(headers: Headers): Promise<Actor> {
  const current = await auth.api.getSession({ headers })
  if (!current) {
    throw new AppError('unauthorized', 'Inicia sesión para continuar.')
  }
  const row = (
    await db
      .select({ role: user.role, disabled: user.disabled })
      .from(user)
      .where(eq(user.id, current.user.id))
  ).at(0)
  if (!row) throw new AppError('unauthorized', 'Inicia sesión para continuar.')
  if (row.disabled) throw new AppError('forbidden', accountDisabledMessage)
  // Store customers sign in with the same auth but never act as staff.
  if (row.role === 'customer') {
    throw new AppError('forbidden', customerOnlyMessage)
  }
  if (row.role === 'rider') {
    throw new AppError('forbidden', riderOnlyMessage)
  }
  const assignments = await db
    .select({
      warehouseId: warehouseAssignments.warehouseId,
      role: warehouseAssignments.role,
    })
    .from(warehouseAssignments)
    .where(eq(warehouseAssignments.userId, current.user.id))
  return {
    userId: current.user.id,
    role: row.role,
    assignments: new Map(assignments.map((a) => [a.warehouseId, a.role])),
  }
}

export type PreparedUser = {
  name: string
  email: string
  username: string | null
  role: UserRole
  passwordHash: string
}

/** Hashes a password the way Better Auth verifies it. Slow: keep it out of transactions. */
export async function hashPassword(password: string) {
  if (password.length < minPasswordLength) {
    throw new AppError(
      'invalid',
      `La contraseña debe tener al menos ${minPasswordLength} caracteres.`,
    )
  }
  const context = await auth.$context
  return context.password.hash(password)
}

/** Validates and hashes outside any transaction: hashing is slow CPU work. */
export async function prepareUser(
  input: NewUserInput,
  role: UserRole,
): Promise<PreparedUser> {
  const name = input.name.trim()
  const username =
    input.username === undefined ? null : normalizeUsername(input.username)
  if (username !== null) {
    const problem = usernameProblem(username)
    if (!name || problem) {
      throw new AppError('invalid', problem ?? 'Escribe el nombre.')
    }
  }
  const email =
    username === null
      ? (input.email ?? '').trim().toLowerCase()
      : internalEmail(username)
  if (!name || !email.includes('@')) {
    throw new AppError('invalid', 'Escribe el nombre y un correo válido.')
  }
  const passwordHash = await hashPassword(input.password)
  return { name, email, username, role, passwordHash }
}

export async function insertUser(executor: Executor, prepared: PreparedUser) {
  const { name, email, username, role, passwordHash } = prepared
  const id = crypto.randomUUID()
  try {
    const [created] = await executor
      .insert(user)
      .values({
        id,
        name,
        email,
        username,
        displayUsername: username,
        emailVerified: true,
        role,
      })
      .returning({
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
      })
    await executor.insert(account).values({
      id: crypto.randomUUID(),
      accountId: id,
      providerId: 'credential',
      userId: id,
      password: passwordHash,
    })
    return created
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        'conflict',
        prepared.username
          ? 'Ya existe un usuario con ese nombre de usuario.'
          : 'Ya existe un usuario con ese correo.',
      )
    }
    throw error
  }
}

/** Creates the first owner. Run once, from the `auth:create-owner` script. */
export async function bootstrapOwner(input: NewUserInput) {
  const prepared = await prepareUser(input, 'owner')
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext('bootstrap-owner'))`,
    )
    const owners = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.role, 'owner'))
      .limit(1)
    if (owners.length) {
      throw new AppError('conflict', 'Ya existe un dueño registrado.')
    }
    return insertUser(tx, prepared)
  })
}

/** The owner creates a staff account; access comes from warehouse assignments. */
export async function createStaffUser(actor: Actor, input: NewUserInput) {
  authorize(actor, 'users.manage')
  const problems = newUserProblems(input, minPasswordLength)
  if (problems.length) throw new AppError('invalid', problems.join(' '))
  const prepared = await prepareUser(input, 'staff')
  return db.transaction((tx) => insertUser(tx, prepared))
}

export const ownerProtectedMessage =
  'La cuenta del dueño no se puede modificar desde aquí.'

const notFoundMessage = 'No encontramos ese usuario o almacén.'

/** Owners reach every warehouse, so an assignment would be meaningless. */
export const ownerAssignmentMessage =
  'El dueño ya tiene acceso a todos los almacenes.'

/** Throws unless `userId` is an existing staff user. */
async function requireStaffTarget(
  userId: string,
  ownerMessage = ownerAssignmentMessage,
) {
  const target = (
    await db
      .select({ role: user.role, email: user.email, username: user.username })
      .from(user)
      .where(eq(user.id, userId))
  ).at(0)
  // Store customers are not staff: to this screen they do not exist.
  if (!target || target.role === 'customer' || target.role === 'rider') {
    throw new AppError('not_found', notFoundMessage)
  }
  if (target.role === 'owner') {
    throw new AppError('invalid', ownerMessage)
  }
  return target
}

/** Edits a staff member's name and sign-in username. */
export async function updateStaffUser(
  actor: Actor,
  input: { userId: string; name: string; username: string },
) {
  authorize(actor, 'users.manage')
  const target = await requireStaffTarget(input.userId, ownerProtectedMessage)
  const name = input.name.trim()
  const username = normalizeUsername(input.username)
  const problems = [
    name ? null : 'Escribe el nombre.',
    usernameProblem(username),
  ].filter((problem) => problem !== null)
  if (problems.length) throw new AppError('invalid', problems.join(' '))
  // A placeholder email follows the username; a real email is left alone.
  const email =
    visibleEmail(target.email) === null ? internalEmail(username) : target.email
  try {
    await db
      .update(user)
      .set({ name, username, displayUsername: username, email })
      .where(eq(user.id, input.userId))
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(
        'conflict',
        'Ya existe un usuario con ese nombre de usuario.',
      )
    }
    throw error
  }
}

/** Sets a new password for a staff member and signs them out everywhere. */
export async function resetStaffPassword(
  actor: Actor,
  input: { userId: string; password: string },
) {
  authorize(actor, 'users.manage')
  await requireStaffTarget(input.userId, ownerProtectedMessage)
  const passwordHash = await hashPassword(input.password)
  await resetAccountPassword(input.userId, passwordHash)
}

/** Deactivates (or reactivates) a staff member; deactivating revokes sessions. */
export async function setStaffDisabled(
  actor: Actor,
  input: { userId: string; disabled: boolean },
) {
  authorize(actor, 'users.manage')
  await requireStaffTarget(input.userId, ownerProtectedMessage)
  await setAccountDisabled(input.userId, input.disabled)
}

/** Deletes a staff account only when nothing references it. */
export async function deleteStaffUser(actor: Actor, input: { userId: string }) {
  authorize(actor, 'users.manage')
  await requireStaffTarget(input.userId, ownerProtectedMessage)
  await deleteAccount(input.userId)
}

/** Grants (or changes) a user's role in one warehouse. */
export async function assignWarehouse(
  actor: Actor,
  input: { userId: string; warehouseId: string; role: WarehouseRole },
) {
  authorize(actor, 'users.manage')
  await requireStaffTarget(input.userId)
  try {
    await db
      .insert(warehouseAssignments)
      .values(input)
      .onConflictDoUpdate({
        target: [warehouseAssignments.userId, warehouseAssignments.warehouseId],
        set: { role: input.role },
      })
  } catch (error) {
    if (isForeignKeyViolation(error)) {
      throw new AppError('not_found', notFoundMessage)
    }
    throw error
  }
}

/** Removes a user's access to one warehouse. */
export async function unassignWarehouse(
  actor: Actor,
  input: { userId: string; warehouseId: string },
) {
  authorize(actor, 'users.manage')
  await requireStaffTarget(input.userId)
  const removed = await db
    .delete(warehouseAssignments)
    .where(
      and(
        eq(warehouseAssignments.userId, input.userId),
        eq(warehouseAssignments.warehouseId, input.warehouseId),
      ),
    )
    .returning({ userId: warehouseAssignments.userId })
  if (!removed.length) throw new AppError('not_found', notFoundMessage)
}

export type UserAssignment = {
  warehouseId: string
  warehouseName: string
  role: WarehouseRole
}

export type ManagedUser = {
  id: string
  name: string
  username: string | null
  /** Null for accounts that only have an internal placeholder email. */
  email: string | null
  disabled: boolean
  role: UserRole
  assignments: Array<UserAssignment>
}

/** Every user with their warehouse assignments: owners first, then by name. */
export async function listUsers(actor: Actor): Promise<Array<ManagedUser>> {
  authorize(actor, 'users.manage')
  const [users, rows] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        disabled: user.disabled,
        role: user.role,
      })
      .from(user)
      .where(and(ne(user.role, 'customer'), ne(user.role, 'rider'))),
    db
      .select({
        userId: warehouseAssignments.userId,
        warehouseId: warehouseAssignments.warehouseId,
        warehouseName: warehouses.name,
        role: warehouseAssignments.role,
      })
      .from(warehouseAssignments)
      .innerJoin(
        warehouses,
        eq(warehouses.id, warehouseAssignments.warehouseId),
      )
      .orderBy(asc(warehouses.name)),
  ])
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name, 'es')
  const rank = (role: UserRole) => (role === 'owner' ? 0 : 1)
  return users
    .sort((a, b) => rank(a.role) - rank(b.role) || byName(a, b))
    .map((row) => ({
      ...row,
      email: visibleEmail(row.email),
      assignments: rows
        .filter((a) => a.userId === row.id)
        .map(({ warehouseId, warehouseName, role }) => ({
          warehouseId,
          warehouseName,
          role,
        })),
    }))
}
