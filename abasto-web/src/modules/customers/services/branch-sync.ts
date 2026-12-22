/**
 * Transaction helpers that keep `customer_branches` (the source of truth) and
 * its mirror `customers.addresses` consistent. Every branch write locks the
 * customer row first, so writers of one customer run one at a time.
 */
import { asc, eq } from 'drizzle-orm'
import type { db } from '#/db'
import { getObjectStorage } from '#/lib/storage/object-storage'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import { customerBranches, customers } from '#/modules/customers/db/schema'

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

export async function lockCustomer(tx: Tx, customerId: string) {
  await tx
    .select({ id: customers.id })
    .from(customers)
    .where(eq(customers.id, customerId))
    .for('update')
}

export const readBranches = (tx: Tx | typeof db, customerId: string) =>
  tx
    .select()
    .from(customerBranches)
    .where(eq(customerBranches.customerId, customerId))
    .orderBy(asc(customerBranches.position), asc(customerBranches.createdAt))

/** Rewrites `customers.addresses` from the branches, in position order. */
export async function mirrorAddresses(tx: Tx, customerId: string) {
  const branches = await readBranches(tx, customerId)
  await tx
    .update(customers)
    .set({ addresses: branches.map((branch) => branch.address) })
    .where(eq(customers.id, customerId))
}

/**
 * Makes the branches match addresses saved as text (already trimmed and
 * non-blank). Unchanged addresses keep their branch; the changed ones pair in
 * order, keeping name, hours and photo but losing the pin; extra lines create
 * branches and missing ones remove theirs. Returns the removed photo keys.
 */
export async function applyAddresses(
  tx: Tx,
  customer: { id: string; name: string },
  addresses: Array<string>,
): Promise<Array<string>> {
  await lockCustomer(tx, customer.id)
  const remaining = await readBranches(tx, customer.id)
  const unchanged = addresses.map((address) => {
    const index = remaining.findIndex((branch) => branch.address === address)
    return index < 0 ? undefined : remaining.splice(index, 1)[0]
  })
  for (const [position, address] of addresses.entries()) {
    const same = unchanged[position]
    const changed = same ? undefined : remaining.shift()
    if (same ?? changed) {
      await tx
        .update(customerBranches)
        .set(
          same
            ? { position }
            : { position, address, latitude: null, longitude: null },
        )
        .where(eq(customerBranches.id, (same ?? changed)!.id))
    } else {
      await tx.insert(customerBranches).values({
        customerId: customer.id,
        name:
          addresses.length === 1 ? customer.name : `Sucursal ${position + 1}`,
        address,
        position,
      })
    }
  }
  for (const branch of remaining) {
    await tx.delete(customerBranches).where(eq(customerBranches.id, branch.id))
  }
  return remaining.flatMap((branch) => branch.photoKey ?? [])
}

/**
 * Deletes branch photo objects after the database change committed. Other
 * keys (registration photos) belong elsewhere. A storage failure only leaves
 * an orphan object, so it never fails the request.
 */
export async function discardBranchPhotos(
  keys: Array<string | null>,
  storage?: ObjectStorage,
) {
  for (const key of keys) {
    if (!key?.startsWith('branches/')) continue
    try {
      await (storage ?? getObjectStorage()).delete(key)
    } catch (error) {
      console.error('Could not delete a branch photo', error)
    }
  }
}
