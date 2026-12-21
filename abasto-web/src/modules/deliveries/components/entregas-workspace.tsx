import { Suspense, lazy, useMemo, useState } from 'react'
import { CheckCheckIcon, InboxIcon } from 'lucide-react'

import { useHydrated } from '#/hooks/use-hydrated'
import { DayControls } from '#/modules/deliveries/components/day-controls'
import { RunsPanel } from '#/modules/deliveries/components/runs-panel'
import {
  useDeliveryPlan,
  usePlanActions,
} from '#/modules/deliveries/hooks/use-delivery-plan'
import { dayTotals, mapPoints } from '#/modules/deliveries/lib/plan-view'
import { runSummary } from '#/modules/deliveries/lib/stop-marks'
import type { EntregasOverview } from '#/modules/deliveries/services/entregas-overview'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { MapPlaceholder } from '#/modules/routes/components/route-map-preview'

const RouteMap = lazy(() =>
  import('#/modules/routes/components/route-map').then((module) => ({
    default: module.RouteMap,
  })),
)

const mapSize =
  'h-[50vh] min-h-[320px] lg:h-[calc(100dvh-15rem)] lg:min-h-[520px]'

type EntregasWorkspaceProps = {
  warehouse: NonNullable<EntregasOverview['warehouse']> & {
    latitude: number
    longitude: number
  }
  riders: EntregasOverview['riders']
  date: string
  onDateChange: (date: string) => void
  runId: string | undefined
  onRunChange: (runId: string | undefined) => void
}

/** Map-first Entregas view: every run in its color, panel with the day's plan. */
export function EntregasWorkspace({
  warehouse,
  riders,
  date,
  onDateChange,
  runId,
  onRunChange,
}: EntregasWorkspaceProps) {
  const browser = useHydrated()
  const query = useDeliveryPlan(warehouse.id, date, true)
  const actions = usePlanActions(warehouse.id, date)
  // Riders ticked by hand, valid for one plan of one day; otherwise the plan's own.
  const [picked, setPicked] = useState<{
    key: string
    riders: ReadonlySet<string>
  } | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)

  const plan = query.data?.plan ?? null
  const unplanned = query.data?.unplannedOrders
  const runs = plan?.runs
  const selected = runs?.find(({ id }) => id === runId)
  const points = useMemo(
    () => mapPoints(runs ?? [], unplanned ?? []),
    [runs, unplanned],
  )
  const hoveredIndex = useMemo(() => {
    if (!hovered) return null
    const index = (runs ?? [])
      .flatMap((run) => run.stops)
      .findIndex(({ id }) => id === hovered)
    return index < 0 ? null : index
  }, [runs, hovered])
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
  const pickKey = `${warehouse.id}:${date}:${plan?.id ?? 'none'}`
  const chosen: ReadonlySet<string> =
    picked?.key === pickKey
      ? picked.riders
      : new Set((runs ?? []).map((run) => run.riderId))
  const origin = {
    latitude: warehouse.latitude,
    longitude: warehouse.longitude,
  }

  if (query.isPending) {
    return (
      <p role="status" className="text-sm text-ink-muted">
        Cargando entregas…
      </p>
    )
  }
  if (query.isError) {
    return (
      <p role="alert" className="text-sm text-[#a3173f]">
        No pudimos cargar las entregas. Intenta de nuevo.
      </p>
    )
  }

  const totals = dayTotals(plan, unplanned ?? [])
  const locked = plan?.status === 'Confirmado'
  const unsettled = (runs ?? []).reduce(
    (acc, run) => acc + runSummary(run.stops).unsettled,
    0,
  )
  const toggle = (riderId: string) =>
    setPicked({
      key: pickKey,
      riders: (() => {
        const next = new Set(chosen)
        if (!next.delete(riderId)) next.add(riderId)
        return next
      })(),
    })

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      {browser ? (
        <Suspense fallback={<MapPlaceholder className={mapSize} />}>
          <RouteMap
            className={mapSize}
            origin={origin}
            points={points}
            routeId={selected?.id}
            color={selected?.color}
            path={selected?.geometry?.coordinates ?? null}
            others={others}
            highlight={hoveredIndex}
            fitKey={`${date}:${plan?.id ?? 'none'}:${plan?.runs.length ?? 0}`}
            onSelectRoute={onRunChange}
          />
        </Suspense>
      ) : (
        <MapPlaceholder className={mapSize} />
      )}
      <div className="grid content-start gap-3 lg:max-h-[calc(100dvh-15rem)] lg:overflow-y-auto lg:pr-1">
        <DayControls
          date={date}
          onDateChange={onDateChange}
          totals={totals}
          riders={riders}
          selectedRiders={chosen}
          onToggleRider={toggle}
          locked={locked}
          hasPlan={plan !== null}
          pending={actions.pending}
          onPropose={() => {
            if (
              plan &&
              !window.confirm(
                'Se descartan los cambios manuales y se arma el reparto de nuevo. ¿Continuar?',
              )
            )
              return
            void actions.propose([...chosen]).then((done) => {
              if (done) onRunChange(undefined)
            })
          }}
        />
        {!totals.orders && (
          <div className="rounded-[12px] border border-dashed border-[#e6dfeb] bg-white p-5 text-sm text-ink-muted">
            <InboxIcon size={20} aria-hidden="true" className="mb-2" />
            No hay pedidos a domicilio para este día. Llegan cuando los clientes
            piden desde la tienda o la app.
          </div>
        )}
        {plan && (
          <>
            {!!query.data.unplanned && (
              <p className="rounded-[10px] bg-[#fff0d1] p-3 text-sm text-[#7d5a14]">
                {query.data.unplanned === 1
                  ? 'Hay 1 pedido sin repartidor (punto gris).'
                  : `Hay ${query.data.unplanned} pedidos sin repartidor (puntos grises).`}{' '}
                Vuelve a proponer para incluirlos.
              </p>
            )}
            <RunsPanel
              plan={plan}
              selectedId={selected?.id}
              onSelect={onRunChange}
              disabled={actions.pending}
              marks={{
                onDelivered: actions.markDelivered,
                onFailed: actions.markFailed,
              }}
              onHover={setHovered}
              onReorder={(id, stopIds) => void actions.reorder(id, stopIds)}
              onMove={(stopId, toRunId) => void actions.move(stopId, toRunId)}
            />
            {locked && unsettled > 0 && (
              <div className="grid gap-2 rounded-[10px] bg-[#fff0d1] p-3 text-sm text-[#7d5a14]">
                {unsettled === 1
                  ? '1 entrega está marcada pero sin cobrar en caja.'
                  : `${unsettled} entregas están marcadas pero sin cobrar en caja.`}{' '}
                Abre la caja y regístralas.
                <ActionButton
                  disabled={actions.pending}
                  onClick={() => void actions.settle(plan.id)}
                >
                  Cobrar entregas en caja
                </ActionButton>
              </div>
            )}
            {locked ? (
              <p className="flex items-center gap-2 rounded-[10px] bg-[#e9f4ef] p-3 text-sm font-[650] text-[#2f6b5a]">
                <CheckCheckIcon size={18} aria-hidden="true" />
                Plan confirmado. Marca cada parada al terminar.
              </p>
            ) : (
              <div className="grid gap-2">
                <ActionButton
                  tone="primary"
                  disabled={actions.pending || !!query.data.unplanned}
                  onClick={() => {
                    if (
                      window.confirm(
                        'Al confirmar, los pedidos pasan a En camino con su repartidor. ¿Confirmar el plan?',
                      )
                    )
                      void actions.confirm(plan.id)
                  }}
                >
                  <CheckCheckIcon size={18} />
                  Confirmar plan
                </ActionButton>
                <p className="text-xs text-[#7d6b72]">
                  ¿Un repartidor llevará producto extra para vender en el
                  camino? Asígnale la carga en Repartos después de confirmar.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
