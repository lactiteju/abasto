/** Pure view helpers of the Entregas page: totals, reordering, map data. */
import { addDays } from '#/modules/deliveries/lib/delivery-date'
import type {
  PlanRunView,
  PlanStopView,
  PlanView,
  UnplannedOrderView,
} from '#/modules/deliveries/services/delivery-plans'

export const UNASSIGNED_COLOR = '#8f7f85'

export type PlanTotals = { orders: number; totalCents: number }

const sum = (rows: ReadonlyArray<{ totalCents: number }>): PlanTotals => ({
  orders: rows.length,
  totalCents: rows.reduce((acc, row) => acc + row.totalCents, 0),
})

/** Orders and money of a run (what the rider collects). */
export const runTotals = (run: Pick<PlanRunView, 'stops'>) => sum(run.stops)

/** Orders and money of the whole day: planned stops plus the ones still loose. */
export function dayTotals(
  plan: Pick<PlanView, 'runs'> | null,
  unplanned: ReadonlyArray<Pick<UnplannedOrderView, 'totalCents'>>,
): PlanTotals {
  const stops = plan?.runs.flatMap((run) => run.stops) ?? []
  return sum([...stops, ...unplanned])
}

/** Change to bring: tendered cash minus the total; null when none is due. */
export function changeDue(
  stop: Pick<PlanStopView, 'totalCents' | 'cashTenderedCents'>,
) {
  const { cashTenderedCents: tendered } = stop
  return tendered !== null && tendered > stop.totalCents
    ? tendered - stop.totalCents
    : null
}

/** Stop ids with `stopId` moved one place up (-1) or down (1); same list at the ends. */
export function shiftStop(
  stopIds: ReadonlyArray<string>,
  stopId: string,
  direction: -1 | 1,
): string[] {
  const from = stopIds.indexOf(stopId)
  const to = from + direction
  if (from < 0 || to < 0 || to >= stopIds.length) return [...stopIds]
  const next = [...stopIds]
  next[from] = stopIds[to]
  next[to] = stopIds[from]
  return next
}

type MapPoint = {
  latitude: number
  longitude: number
  label: string
  text: string
  color: string
}

/** Pins of the map: planned stops numbered in their run color, loose orders gray. */
export function mapPoints(
  runs: ReadonlyArray<PlanRunView>,
  unplanned: ReadonlyArray<UnplannedOrderView>,
): MapPoint[] {
  return [
    ...runs.flatMap((run) =>
      run.stops.map((stop, index) => ({
        latitude: stop.latitude,
        longitude: stop.longitude,
        label: `${run.riderName}, parada ${index + 1}: ${stop.customerName}`,
        text: String(index + 1),
        color: run.color,
      })),
    ),
    ...unplanned.map((order) => ({
      latitude: order.latitude,
      longitude: order.longitude,
      label: `Sin asignar: ${order.customerName}`,
      text: '·',
      color: UNASSIGNED_COLOR,
    })),
  ]
}

const dateLabel = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

/** "miércoles, 23 de diciembre" for a YYYY-MM-DD day. */
export const formatPlanDate = (date: string) =>
  dateLabel.format(new Date(`${date}T00:00:00Z`))

/** Valid YYYY-MM-DD search value, or undefined. */
export function parsePlanDate(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return
  return addDays(value, 0) === value ? value : undefined
}

const DONE_COLOR = '#2f6b5a'
const FAILED_COLOR = '#a3173f'

/** Monitoring pins: numbered per run, green when delivered, red when not, run color while pending. */
export function monitorPoints(runs: ReadonlyArray<PlanRunView>): MapPoint[] {
  return runs.flatMap((run) =>
    run.stops.map((stop, index) => ({
      latitude: stop.latitude,
      longitude: stop.longitude,
      label: `${run.riderName}, parada ${index + 1}: ${stop.customerName} (${stop.status})`,
      text: String(index + 1),
      color:
        stop.status === 'Entregado'
          ? DONE_COLOR
          : stop.status === 'No entregado'
            ? FAILED_COLOR
            : run.color,
    })),
  )
}

/** «5 de 12»: stops marked (delivered or not) over all the run's stops. */
export const progressLabel = (run: Pick<PlanRunView, 'stops'>) =>
  `${run.stops.filter((stop) => stop.status !== 'Pendiente').length} de ${run.stops.length}`

/** Riders whose run already has a mark: their orders can no longer change. */
export function startedRiderIds(
  runs: ReadonlyArray<Pick<PlanRunView, 'riderId' | 'stops'>>,
): Set<string> {
  return new Set(
    runs
      .filter((run) => run.stops.some((stop) => stop.status !== 'Pendiente'))
      .map((run) => run.riderId),
  )
}
