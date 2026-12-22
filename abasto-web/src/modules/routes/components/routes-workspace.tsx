import { Suspense, lazy, useMemo, useState } from 'react'

import { useMountedAfterHydration } from '#/components/layout/use-mounted-after-hydration'
import { ArchivedRoutes } from '#/modules/routes/components/archived-routes'
import { DiscardChangesDialog } from '#/modules/routes/components/discard-changes-dialog'
import { NewRouteForm } from '#/modules/routes/components/new-route-form'
import { MapPlaceholder } from '#/modules/routes/components/route-map-preview'
import { RouteItemBody } from '#/modules/routes/components/route-item-body'
import { RoutesPanel } from '#/modules/routes/components/routes-panel'
import { useRouteDraft } from '#/modules/routes/hooks/use-route-draft'
import { addPoint, relocatePoint } from '#/modules/routes/lib/route-draft'
import { nextRouteColor } from '#/modules/routes/lib/route-colors'
import type {
  RouteSummary,
  RouteWarehouse,
} from '#/modules/routes/server/routes-overview'
import { useRouteActions } from '#/modules/routes/hooks/use-route-actions'

const RouteMap = lazy(() =>
  import('#/modules/routes/components/route-map').then((module) => ({
    default: module.RouteMap,
  })),
)

const mapSize =
  'h-[50vh] min-h-[320px] lg:h-[calc(100dvh-15rem)] lg:min-h-[520px]'

type RoutesWorkspaceProps = {
  warehouse: RouteWarehouse & { latitude: number; longitude: number }
  routes: ReadonlyArray<RouteSummary>
  riders: ReadonlyArray<{ id: string; name: string }>
  selectedId: string | undefined
  onSelect: (routeId: string | undefined) => void
}

/** Where the user was going when unsaved points stopped them. */
type Leaving = { label: string; run: () => void }

/** Map-first Rutas view: all routes on one map, panel with an accordion. */
export function RoutesWorkspace({
  warehouse,
  routes,
  riders,
  selectedId,
  onSelect,
}: RoutesWorkspaceProps) {
  const browser = useMountedAfterHydration()
  const actions = useRouteActions(warehouse.id)
  const [creating, setCreating] = useState(false)
  const [leaving, setLeaving] = useState<Leaving>()
  const [hovered, setHovered] = useState<number | null>(null)
  const active = useMemo(() => routes.filter((route) => route.active), [routes])
  const archived = routes.filter((route) => !route.active)
  const selected = active.find(({ id }) => id === selectedId)
  const { draft, setDraft, dirty } = useRouteDraft(selected)
  const origin = {
    latitude: warehouse.latitude,
    longitude: warehouse.longitude,
  }
  const others = useMemo(
    () =>
      active
        .filter(({ id }) => id !== selected?.id)
        .map(({ id, color, geometry }) => ({
          id,
          color,
          path: geometry?.coordinates ?? null,
        })),
    [active, selected?.id],
  )
  const path = useMemo(
    () => selected?.geometry?.coordinates ?? null,
    [selected?.geometry],
  )

  /** Selecting another route (or collapsing) asks before dropping edits. */
  const requestSelect = (id: string | undefined) => {
    if (id === selected?.id) return
    const run = () => {
      setCreating(false)
      onSelect(id)
    }
    if (dirty) setLeaving({ label: 'Salir sin guardar', run })
    else run()
  }

  const startNew = () => {
    const run = () => setCreating(true)
    if (dirty) setLeaving({ label: 'Crear otro sin guardar', run })
    else run()
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      {browser ? (
        <Suspense fallback={<MapPlaceholder className={mapSize} />}>
          <RouteMap
            className={mapSize}
            origin={origin}
            points={selected ? draft : []}
            routeId={selected?.id}
            color={selected?.color}
            path={path}
            others={others}
            stale={dirty}
            highlight={hovered}
            onSelectRoute={requestSelect}
            onAdd={
              selected
                ? (latitude, longitude) =>
                    !actions.pending &&
                    setDraft((d) => addPoint(d, latitude, longitude))
                : undefined
            }
            onMove={
              selected
                ? (index, latitude, longitude) =>
                    setDraft((d) =>
                      relocatePoint(d, index, latitude, longitude),
                    )
                : undefined
            }
          />
        </Suspense>
      ) : (
        <MapPlaceholder className={mapSize} />
      )}
      <div className="lg:max-h-[calc(100dvh-15rem)] lg:overflow-y-auto lg:pr-1">
        <RoutesPanel
          routes={active}
          riders={riders}
          selectedId={selected?.id}
          onSelect={requestSelect}
          creating={creating}
          onNew={startNew}
          newForm={
            <NewRouteForm
              warehouseId={warehouse.id}
              riders={riders}
              suggestedColor={nextRouteColor(active.map(({ color }) => color))}
              onCancel={() => setCreating(false)}
              onCreated={(id) => {
                setCreating(false)
                onSelect(id)
              }}
            />
          }
          renderBody={(route) => (
            <RouteItemBody
              warehouseId={warehouse.id}
              route={route}
              riders={riders}
              draft={draft}
              setDraft={setDraft}
              dirty={dirty}
              onHover={setHovered}
              onArchived={() => onSelect(undefined)}
            />
          )}
          archived={
            <ArchivedRoutes warehouseId={warehouse.id} routes={archived} />
          }
        />
      </div>
      {leaving && (
        <DiscardChangesDialog
          confirmLabel={leaving.label}
          onConfirm={leaving.run}
          onClose={() => setLeaving(undefined)}
        />
      )}
    </div>
  )
}
