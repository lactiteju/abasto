/** Read-only union of sale outings and delivery runs: list and live map. */
import type { StatusTone } from '#/components/status-badge'
import { riderMarkers } from '#/modules/deliveries/lib/live-view'
import { monitorPoints } from '#/modules/deliveries/lib/plan-view'
import { runSummary } from '#/modules/deliveries/lib/stop-marks'
import { businessDate } from '#/modules/orders/services/clock'
import type { DeliveryOuting } from '#/modules/outings/services/delivery-outings'
import { formatCents } from '#/modules/pricing/lib/money'
import { routePins } from '#/modules/riders/lib/live-routes'
import { runStatus } from '#/modules/riders/lib/rider-directory-view'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'
import type { LiveRoute } from '#/modules/riders/services/rider-live'

/** Path color of a sale outing without a recorrido. */
export const SALE_COLOR = '#5b2a86'

export type OutingKind = 'venta' | 'entrega'

export const outingKindLabel: Record<OutingKind, string> = {
  venta: 'Venta en ruta',
  entrega: 'Entrega de pedidos',
}

export function deliveryStatus(
  run: Pick<DeliveryOuting, 'date' | 'stops'>,
  today: string,
): { label: string; tone: StatusTone } {
  return runStatus({ date: run.date, summary: runSummary(run.stops) }, today)
}

/** Cash of a delivery run: what is left to collect, and what the rider reported. */
export function runCashLabel(stops: DeliveryOuting['stops']) {
  const { delivered, reportedCents, expectedCents } = runSummary(stops)
  const left = stops
    .filter(({ status }) => status === 'Pendiente')
    .reduce((sum, { totalCents }) => sum + totalCents, 0)
  const parts = [
    delivered
      ? `Efectivo reportado ${formatCents(reportedCents)} de ${formatCents(expectedCents)}`
      : null,
    left ? `${formatCents(left)} por cobrar` : null,
  ].filter(Boolean)
  return parts.join(' · ') || 'Sin efectivo por cobrar'
}

type Base = { id: string; date: string; open: boolean }

export type Outing = Base &
  (
    | { kind: 'venta'; sale: AssignmentDetail }
    | { kind: 'entrega'; run: DeliveryOuting }
  )

/** Open outings first, then newest first. */
export function outingList(input: {
  sales: ReadonlyArray<AssignmentDetail>
  deliveries: ReadonlyArray<DeliveryOuting>
  today: string
}): Outing[] {
  const sales: Outing[] = input.sales.map((sale) => ({
    kind: 'venta',
    id: sale.id,
    date: businessDate(new Date(sale.closedAt ?? sale.createdAt)),
    open: sale.status === 'En ruta',
    sale,
  }))
  const deliveries: Outing[] = input.deliveries.map((run) => ({
    kind: 'entrega',
    id: run.id,
    date: run.date,
    open: deliveryStatus(run, input.today).label !== 'Terminada',
    run,
  }))
  return [...sales, ...deliveries].sort(
    (a, b) =>
      Number(b.open) - Number(a.open) ||
      (a.date === b.date ? 0 : a.date < b.date ? 1 : -1),
  )
}

type Positions = Parameters<typeof riderMarkers>[1]

/** One map for both kinds: one car per rider, the selected outing on top. */
export function outingMap(input: {
  live: ReadonlyArray<LiveRoute>
  runs: ReadonlyArray<DeliveryOuting>
  positions: Positions
  now: Date
  selectedId: string | undefined
}) {
  const outings = [
    ...input.live.map((outing) => ({
      id: outing.assignmentId,
      riderId: outing.riderId,
      riderName: outing.riderName,
      color: outing.route?.color ?? SALE_COLOR,
      path: outing.route?.path?.coordinates ?? null,
    })),
    ...input.runs.map((run) => ({
      id: run.id,
      riderId: run.riderId,
      riderName: run.riderName,
      color: run.color,
      path: run.geometry?.coordinates ?? null,
    })),
  ]
  const found = outings.find(({ id }) => id === input.selectedId)
  const sale = input.live.find((o) => o.assignmentId === found?.id)
  const run = input.runs.find((r) => r.id === found?.id)
  const perRider = new Map<string, (typeof outings)[number]>()
  for (const outing of found ? [found, ...outings] : outings) {
    if (!perRider.has(outing.riderId)) perRider.set(outing.riderId, outing)
  }
  return {
    cars: riderMarkers([...perRider.values()], input.positions, input.now),
    selected: found && {
      id: found.id,
      color: found.color,
      path: found.path,
    },
    others: outings
      .filter(({ id }) => id !== found?.id)
      .map(({ id, color, path }) => ({ id, color, path })),
    pins: sale ? routePins(sale) : monitorPoints(run ? [run] : [...input.runs]),
  }
}
