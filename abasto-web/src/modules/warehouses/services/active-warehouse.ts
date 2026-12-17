import { can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { pickWarehouse } from '#/modules/warehouses/lib/warehouse-choice'
import { getPreferredWarehouseId } from '#/modules/warehouses/services/preferred-warehouse'
import { listWarehouses } from '#/modules/warehouses/services/warehouses'
import type { ListedWarehouse } from '#/modules/warehouses/services/warehouses'

/**
 * The warehouse the actor works in: URL choice → the topbar cookie → the
 * user's default → the business default → the first one. Only warehouses the
 * actor operates (owner: all; staff: assigned) can be selected.
 */
export async function resolveActiveWarehouse(
  actor: Actor,
  requestedId?: string,
  cookieId?: string | null,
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
  return {
    warehouses,
    selected: pickWarehouse(warehouses, {
      requestedId,
      cookieId,
      preferredId: preferred,
    }),
    preferredId: warehouses.some(({ id }) => id === preferred)
      ? preferred
      : null,
  }
}
