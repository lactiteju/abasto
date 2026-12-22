import { Suspense, lazy, useMemo } from 'react'

import { useHydrated } from '#/hooks/use-hydrated'
import { OutingCards } from '#/modules/outings/components/outing-cards'
import { outingMap } from '#/modules/outings/lib/outing-view'
import type { DeliveryOuting } from '#/modules/outings/services/delivery-outings'
import { useLivePositions, useNow } from '#/modules/riders/hooks/use-rider-live'
import type { LiveRoute } from '#/modules/riders/services/rider-live'
import { MapPlaceholder } from '#/modules/routes/components/route-map-preview'

const RouteMap = lazy(() =>
  import('#/modules/routes/components/route-map').then((module) => ({
    default: module.RouteMap,
  })),
)

const mapSize = 'h-[50vh] min-h-[320px] lg:h-[460px]'

type Props = {
  warehouseId: string
  origin: { latitude: number; longitude: number }
  live: ReadonlyArray<LiveRoute>
  runs: ReadonlyArray<DeliveryOuting>
  selectedId: string | undefined
  onSelect: (outingId: string | undefined) => void
}

/** Open sale outings and delivery runs on one map, with one card each. */
export function OutingMap({
  warehouseId,
  origin,
  live,
  runs,
  selectedId,
  onSelect,
}: Props) {
  const browser = useHydrated()
  const now = useNow()
  const positions = useLivePositions(warehouseId, [
    ...new Set([...live, ...runs].map(({ riderId }) => riderId)),
  ]).data
  const view = useMemo(
    () =>
      outingMap({
        live,
        runs,
        positions: positions ?? [],
        now,
        selectedId,
      }),
    [live, runs, positions, now, selectedId],
  )
  return (
    <section aria-label="Mapa de salidas" className="mb-6 grid gap-3">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {browser ? (
          <Suspense fallback={<MapPlaceholder className={mapSize} />}>
            <RouteMap
              className={mapSize}
              origin={origin}
              points={view.pins}
              routeId={view.selected?.id}
              color={view.selected?.color}
              path={view.selected?.path ?? null}
              others={view.others}
              riders={view.cars}
              fitKey={`${view.selected?.id ?? 'all'}:${live.length}:${runs.length}`}
              onSelectRoute={onSelect}
            />
          </Suspense>
        ) : (
          <MapPlaceholder className={mapSize} />
        )}
        <OutingCards
          live={live}
          runs={runs}
          positions={positions ?? []}
          now={now}
          selectedId={view.selected?.id}
          onSelect={onSelect}
        />
      </div>
      <p className="text-xs text-ink-muted">
        El mapa se actualiza cada 15 segundos. Los autos aparecen cuando el
        repartidor comparte su ubicación; en gris, sin señal en más de 10
        minutos.
      </p>
    </section>
  )
}
