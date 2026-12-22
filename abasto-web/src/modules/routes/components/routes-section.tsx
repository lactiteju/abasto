import { useState } from 'react'

import { RoutesWorkspace } from '#/modules/routes/components/routes-workspace'
import { WarehouseLocationPicker } from '#/modules/routes/components/warehouse-location-picker'
import { useRoutesOverview } from '#/modules/routes/hooks/use-routes-overview'

type RoutesSectionProps = {
  /** The warehouse selected on the page; the section reloads when it changes. */
  warehouseId: string
  /** Selected (expanded) route; omit to let the section keep it internally. */
  routeId?: string
  /** Called when a route is selected (id) or collapsed (undefined). */
  onRouteChange?: (routeId: string | undefined) => void
}

/**
 * Rutas tab, map-first: one map with every route of the warehouse in its own
 * color and a side panel (accordion) to edit the selected one. While the
 * warehouse has no coordinates it shows the location picker instead.
 * Fetches its own data with TanStack Query. Pass `routeId` + `onRouteChange`
 * to drive the selected route from the URL, or leave both out for local state.
 */
export function RoutesSection({
  warehouseId,
  routeId,
  onRouteChange,
}: RoutesSectionProps) {
  const [localId, setLocalId] = useState<string>()
  const query = useRoutesOverview(warehouseId)
  const controlled = onRouteChange !== undefined
  const selectedId = controlled ? routeId : localId
  const choose = (id: string | undefined) =>
    controlled ? onRouteChange(id) : setLocalId(id)

  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-ink-muted">
        Cargando recorridos…
      </p>
    )
  }
  if (query.isError) {
    return (
      <p role="alert" className="text-sm text-[#a3173f]">
        No pudimos cargar los recorridos. Intenta de nuevo.
      </p>
    )
  }
  const { warehouse, routes, riders } = query.data
  if (!warehouse) return null
  const { latitude, longitude } = warehouse
  return (
    <section aria-label="Recorridos">
      {latitude === null || longitude === null ? (
        <WarehouseLocationPicker
          warehouseId={warehouse.id}
          warehouseName={warehouse.name}
        />
      ) : (
        <RoutesWorkspace
          warehouse={{ ...warehouse, latitude, longitude }}
          routes={routes}
          riders={riders}
          selectedId={selectedId}
          onSelect={choose}
        />
      )}
    </section>
  )
}
