import { Suspense, lazy, useMemo, useState } from 'react'
import { CarFrontIcon, TriangleAlertIcon } from 'lucide-react'

import { useHydrated } from '#/hooks/use-hydrated'
import { cn } from '#/lib/utils/cn'
import { riderMarkers, runSignal } from '#/modules/deliveries/lib/live-view'
import {
  useLivePositions,
  useLiveRoutes,
  useNow,
} from '#/modules/riders/hooks/use-rider-live'
import { routePins, visitProgress } from '#/modules/riders/lib/live-routes'
import { ColorDot } from '#/modules/routes/components/route-color-picker'
import { MapPlaceholder } from '#/modules/routes/components/route-map-preview'

const RouteMap = lazy(() =>
  import('#/modules/routes/components/route-map').then((module) => ({
    default: module.RouteMap,
  })),
)

const mapSize = 'h-[360px] lg:h-[420px]'

type Props = {
  warehouseId: string
  origin: { latitude: number; longitude: number } | null
}

/** Riders out on a normal route with their live position over their route. */
export function LiveRoutesPanel({ warehouseId, origin }: Props) {
  const browser = useHydrated()
  const now = useNow()
  const query = useLiveRoutes(warehouseId)
  const outings = query.data
  const live = useLivePositions(
    warehouseId,
    (outings ?? []).map(({ riderId }) => riderId),
  )
  const positions = live.data
  const [focusId, setFocusId] = useState<string>()
  const focused = outings?.find(({ assignmentId }) => assignmentId === focusId)
  const cars = useMemo(
    () =>
      riderMarkers(
        (outings ?? []).map((outing) => ({
          id: outing.assignmentId,
          riderId: outing.riderId,
          riderName: outing.riderName,
          color: outing.route?.color ?? '#5b2a86',
        })),
        positions ?? [],
        now,
      ),
    [outings, positions, now],
  )
  const others = useMemo(
    () =>
      (outings ?? [])
        .filter(
          ({ assignmentId, route }) =>
            route && assignmentId !== focused?.assignmentId,
        )
        .map(({ assignmentId, route }) => ({
          id: assignmentId,
          color: route?.color ?? '#5b2a86',
          path: route?.path?.coordinates ?? null,
        })),
    [outings, focused?.assignmentId],
  )
  const pins = useMemo(() => (focused ? routePins(focused) : []), [focused])
  if (!outings?.length || !origin) return null
  return (
    <section aria-label="En ruta ahora" className="mb-6 grid gap-3">
      <h2 className="text-base font-[650] text-ink-heading">En ruta ahora</h2>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        {browser ? (
          <Suspense fallback={<MapPlaceholder className={mapSize} />}>
            <RouteMap
              className={mapSize}
              origin={origin}
              points={pins}
              routeId={focused?.assignmentId}
              color={focused?.route?.color}
              path={focused?.route?.path?.coordinates ?? null}
              others={others}
              riders={cars}
              fitKey={`${focused?.assignmentId ?? 'all'}:${outings.length}`}
              onSelectRoute={setFocusId}
            />
          </Suspense>
        ) : (
          <MapPlaceholder className={mapSize} />
        )}
        <div className="grid content-start gap-3">
          {outings.map((outing) => {
            const signal = runSignal(outing.riderId, positions ?? [], now)
            const active = outing.assignmentId === focused?.assignmentId
            const progress = visitProgress(outing)
            return (
              <button
                key={outing.assignmentId}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  setFocusId(active ? undefined : outing.assignmentId)
                }
                className={cn(
                  'grid gap-1.5 rounded-[12px] border bg-white p-3.5 text-left',
                  active ? 'border-[#5b2a86]' : 'border-[#eee7e0]',
                )}
              >
                <span className="flex items-center gap-2 text-sm font-[650] text-ink-heading">
                  <ColorDot color={outing.route?.color ?? '#5b2a86'} />
                  <CarFrontIcon size={16} aria-hidden="true" />
                  {outing.riderName}
                  {progress && (
                    <span className="ml-auto tabular-nums">{progress}</span>
                  )}
                </span>
                <span className="text-xs text-ink-muted">
                  {outing.route ? outing.route.name : 'Sin ruta asignada'}
                </span>
                <span
                  className={cn(
                    'flex items-center gap-1.5 text-xs',
                    signal.stale
                      ? 'font-[650] text-[#7d5a14]'
                      : 'text-ink-muted',
                  )}
                >
                  {signal.stale && (
                    <TriangleAlertIcon size={14} aria-hidden="true" />
                  )}
                  Última señal: {signal.label}
                  {signal.stale && ' · sin señal reciente'}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
