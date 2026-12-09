import { can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { getPreferredWarehouseId } from '#/modules/warehouses/services/preferred-warehouse'
import { listWarehouses } from '#/modules/warehouses/services/warehouses'
import type { ListedWarehouse } from '#/modules/warehouses/services/warehouses'

/**
 * The warehouse the actor works in: URL choice → the user's default → the
 * business default → the first one. Only warehouses the actor operates
 * (owner: all; staff: assigned) can be selected.
 */
export async function resolveActiveWarehouse(
  actor: Actor,
  requestedId?: string,
): Promise<{
  warehouses: Array<ListedWarehouse>
  selected: ListedWarehouse | undefined
  /** The user's own default when it is one they can operate. */
  preferredId: string | null
}> {
  const warehouses = (await listWarehouses(actor)).filter(({ id }) =>
    can(actor, 'warehouse.operate', id),
  )
  const preferred = await getPreferredWarehouseId(actor)
  const selected =
    warehouses.find(({ id }) => id === requestedId) ??
    warehouses.find(({ id }) => id === preferred) ??
    warehouses.find(({ isDefault }) => isDefault) ??
    warehouses.at(0)
  return {
    warehouses,
    selected,
    preferredId: warehouses.some(({ id }) => id === preferred)
      ? preferred
      : null,
  }
}
