/** What the topbar warehouse selector needs. */
export type WarehouseNav = {
  warehouses: Array<{ id: string; name: string; isDefault: boolean }>
  selectedId: string | null
  /** Only the owner can mark the business default. */
  canSetDefault: boolean
}
