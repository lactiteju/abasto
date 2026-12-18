/** `?almacen=` value that explicitly means "no warehouse filter". */
export const allWarehouses = 'todos'

/**
 * Warehouse the reports filter by. Without `?almacen=` they follow the active
 * warehouse of the top bar; `todos` means the whole business (no filter).
 */
export function effectiveWarehouse(
  almacen: string | undefined,
  activeId: string | null | undefined,
): string | undefined {
  if (almacen === allWarehouses) return undefined
  return almacen ?? activeId ?? undefined
}

/** Clearing the warehouse filter must stay explicit, or the default returns. */
export function withExplicitWarehouse<T extends { almacen?: string }>(
  patch: T,
): T {
  return 'almacen' in patch && !patch.almacen
    ? { ...patch, almacen: allWarehouses }
    : patch
}
