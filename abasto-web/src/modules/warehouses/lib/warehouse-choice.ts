/**
 * Whether the user has a warehouse to choose. Lists come already scoped by
 * the server (staff: their assignments; owner: every warehouse), so a user
 * with a single warehouse works in it without any selector.
 */
export function hasWarehouseChoice(
  warehouses: ReadonlyArray<{ id: string }>,
): boolean {
  return warehouses.length > 1
}

/**
 * Which warehouse is active. Priority: the URL choice (deep links) → the
 * cookie set by the topbar selector → the user's own default → the business
 * default → the first one. `warehouses` come already scoped to the actor and
 * default-first, so an id that is not in it can never be selected.
 */
export function pickWarehouse<T extends { id: string; isDefault?: boolean }>(
  warehouses: ReadonlyArray<T>,
  choice: {
    requestedId?: string | null
    cookieId?: string | null
    preferredId?: string | null
  } = {},
): T | undefined {
  const byId = (id?: string | null) =>
    id ? warehouses.find((warehouse) => warehouse.id === id) : undefined
  return (
    byId(choice.requestedId) ??
    byId(choice.cookieId) ??
    byId(choice.preferredId) ??
    warehouses.find(({ isDefault }) => isDefault) ??
    warehouses.at(0)
  )
}
