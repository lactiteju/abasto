import { and, asc, eq } from 'drizzle-orm'
import { db } from '#/db'
import { isUniqueViolation } from '#/db/errors'
import { AppError } from '#/lib/errors'
import { authorize, can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { customers } from '#/modules/customers/db/schema'

export type Customer = typeof customers.$inferSelect
export type CustomerInput = {
  /** The warehouse that owns the customer (the actor's active one). */
  warehouseId: string
  name: string
  contact?: string
  phone?: string
  addresses?: Array<string>
  notes?: string
}
export type CustomerPatch = Partial<Omit<CustomerInput, 'warehouseId'>> & {
  active?: boolean
}

const duplicate = () =>
  new AppError('conflict', 'Ya existe un cliente con ese nombre.')

export const customerNotFound = () =>
  new AppError('not_found', 'No encontramos ese cliente.')

function cleaned(input: CustomerPatch): CustomerPatch {
  const values: CustomerPatch = {}
  if (input.name !== undefined) {
    values.name = input.name.trim()
    if (!values.name) {
      throw new AppError('invalid', 'Escribe el nombre del cliente.')
    }
  }
  if (input.contact !== undefined) values.contact = input.contact.trim()
  if (input.phone !== undefined) values.phone = input.phone.trim()
  if (input.notes !== undefined) values.notes = input.notes.trim()
  if (input.addresses !== undefined) {
    values.addresses = input.addresses.map((a) => a.trim()).filter(Boolean)
  }
  if (input.active !== undefined) values.active = input.active
  return values
}

export async function createCustomer(
  actor: Actor,
  input: CustomerInput,
): Promise<Customer> {
  authorize(actor, 'customers.manage')
  authorize(actor, 'warehouse.operate', input.warehouseId)
  const values = {
    ...(cleaned(input) as Omit<CustomerInput, 'warehouseId'>),
    warehouseId: input.warehouseId,
  }
  try {
    const [created] = await db.insert(customers).values(values).returning()
    return created
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicate()
    throw error
  }
}

export async function updateCustomer(
  actor: Actor,
  id: string,
  patch: CustomerPatch,
  warehouseId: string,
): Promise<Customer> {
  authorize(actor, 'customers.manage')
  authorize(actor, 'warehouse.operate', warehouseId)
  const values = cleaned(patch)
  const scope = and(
    eq(customers.id, id),
    eq(customers.warehouseId, warehouseId),
  )
  try {
    const query = Object.keys(values).length
      ? db.update(customers).set(values).where(scope).returning()
      : db.select().from(customers).where(scope)
    const current = (await query).at(0)
    if (!current) throw customerNotFound()
    return current
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicate()
    throw error
  }
}

/**
 * "Delete" = soft delete: orders, rules and cash movements reference the
 * customer, so it is only hidden from lists and new sales (`active = false`).
 */
export function setCustomerActive(
  actor: Actor,
  id: string,
  active: boolean,
  warehouseId: string,
): Promise<Customer> {
  return updateCustomer(actor, id, { active }, warehouseId)
}

/**
 * Customers of one warehouse; the actor must operate it (staff: assigned ones).
 * The owner's list can be filtered by `active`; everyone else gets active only.
 */
export async function listCustomers(
  actor: Actor,
  filter: { warehouseId: string; active?: boolean },
): Promise<Array<Customer>> {
  authorize(actor, 'warehouse.operate', filter.warehouseId)
  const active = can(actor, 'customers.manage') ? filter.active : true
  return db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.warehouseId, filter.warehouseId),
        active === undefined ? undefined : eq(customers.active, active),
      ),
    )
    .orderBy(asc(customers.name))
}

/** One customer of the given warehouse; any other warehouse's is not found. */
export async function getCustomer(
  actor: Actor,
  id: string,
  warehouseId: string,
): Promise<Customer> {
  authorize(actor, 'warehouse.operate', warehouseId)
  const inWarehouse = and(
    eq(customers.id, id),
    eq(customers.warehouseId, warehouseId),
  )
  const visible = can(actor, 'customers.manage')
    ? inWarehouse
    : and(inWarehouse, eq(customers.active, true))
  const customer = (await db.select().from(customers).where(visible)).at(0)
  if (!customer) throw customerNotFound()
  return customer
}
