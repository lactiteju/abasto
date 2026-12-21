import { Suspense, lazy, useMemo } from 'react'
import { CarFrontIcon } from 'lucide-react'

import { useHydrated } from '#/hooks/use-hydrated'
import { ColorDot } from '#/modules/routes/components/route-color-picker'
import { useDeliveryPlan } from '#/modules/deliveries/hooks/use-delivery-plan'
import {
  monitorPoints,
  progressLabel,
} from '#/modules/deliveries/lib/plan-view'
import { runSummary } from '#/modules/deliveries/lib/stop-marks'
import type { EntregasOverview } from '#/modules/deliveries/services/entregas-overview'
import { formatKm, formatMinutes } from '#/modules/routes/lib/route-format'
import { MapPlaceholder } from '#/modules/routes/components/route-map-preview'
import { formatCents } from '#/modules/pricing/lib/money'
import { cn } from '#/lib/utils/cn'

const RouteMap = lazy(() =>
  import('#/modules/routes/components/route-map').then((module) => ({
    default: module.RouteMap,
  })),
)

const mapSize =
  'h-[50vh] min-h-[320px] lg:h-[calc(100dvh-15rem)] lg:min-h-[520px]'

type Props = {
  warehouse: NonNullable<EntregasOverview['warehouse']> & {
    latitude: number
    longitude: number
  }
  date: string
  runId: string | undefined
  onRunChange: (runId: string | undefined) => void
}

/** Mapa tab: monitoring only. Runs in color, stops by status, one card per rider. */
export function DeliveryMapTab({ warehouse, date, runId, onRunChange }: Props) {
  const browser = useHydrated()
  const query = useDeliveryPlan(warehouse.id, date, true)
  const runs = query.data?.plan?.runs
  const selected = runs?.find(({ id }) => id === runId)
  const points = useMemo(() => monitorPoints(runs ?? []), [runs])
  const others = useMemo(
    () =>
      (runs ?? [])
        .filter(({ id }) => id !== selected?.id)
        .map(({ id, color, geometry }) => ({
          id,
          color,
          path: geometry?.coordinates ?? null,
        })),
    [runs, selected?.id],
  )
  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-ink-muted">
        Cargando mapa…
      </p>
    )
  }
  if (query.isError) {
    return (
      <p role="alert" className="text-sm text-[#a3173f]">
        No pudimos cargar el mapa. Intenta de nuevo.
      </p>
    )
  }
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      {browser ? (
        <Suspense fallback={<MapPlaceholder className={mapSize} />}>
          <RouteMap
            className={mapSize}
            origin={{
              latitude: warehouse.latitude,
              longitude: warehouse.longitude,
            }}
            points={points}
            routeId={selected?.id}
            color={selected?.color}
            path={selected?.geometry?.coordinates ?? null}
            others={others}
            fitKey={`${date}:${selected?.id ?? 'all'}:${runs?.length ?? 0}`}
            onSelectRoute={onRunChange}
          />
        </Suspense>
      ) : (
        <MapPlaceholder className={mapSize} />
      )}
      <div className="grid content-start gap-3 lg:max-h-[calc(100dvh-15rem)] lg:overflow-y-auto lg:pr-1">
        {!runs?.length && (
          <p className="rounded-[12px] border border-dashed border-[#e6dfeb] bg-white p-5 text-sm text-ink-muted">
            Aún no hay repartidores con pedidos para este día. Asígnalos en la
            pestaña Pedidos.
          </p>
        )}
        {runs?.map((run) => {
          const summary = runSummary(run.stops)
          const active = run.id === selected?.id
          return (
            <button
              key={run.id}
              type="button"
              aria-pressed={active}
              onClick={() => onRunChange(active ? undefined : run.id)}
              className={cn(
                'grid gap-2 rounded-[12px] border bg-white p-3.5 text-left',
                active ? 'border-[#5b2a86]' : 'border-[#eee7e0]',
              )}
            >
              <span className="flex items-center gap-2 text-sm font-[650] text-ink-heading">
                <ColorDot color={run.color} />
                <CarFrontIcon size={16} aria-hidden="true" />
                {run.riderName}
                <span className="ml-auto tabular-nums">
                  {progressLabel(run)}
                </span>
              </span>
              <span className="text-xs text-ink-muted">
                {run.distanceKm !== null && run.durationMin !== null
                  ? `${formatKm(run.distanceKm)} · ${formatMinutes(run.durationMin)} · `
                  : ''}
                Efectivo reportado {formatCents(summary.reportedCents)} de{' '}
                {formatCents(summary.expectedCents)}
              </span>
              <span className="text-xs text-ink-muted">
                Última señal: Sin señal
              </span>
            </button>
          )
        })}
        <p className="text-xs text-ink-muted">
          El mapa solo monitorea: el repartidor marca las entregas desde su
          teléfono. Los autos aparecen cuando el repartidor comparte su
          ubicación.
        </p>
      </div>
    </div>
  )
}
