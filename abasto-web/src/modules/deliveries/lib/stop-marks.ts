/**
 * Pure rules of a stop mark (shared by the web console and the rider API):
 * failure reasons, the client timestamp, the day a failed order is retried
 * and the per-run summary.
 */
import {
  addDays,
  deliveryDateFor,
} from '#/modules/deliveries/lib/delivery-date'

export const stopFailReasons = [
  'No estaba',
  'No quiso',
  'Dirección no encontrada',
  'Otro',
] as const
export type StopFailReason = (typeof stopFailReasons)[number]

/** What happens to the order of a failed stop. */
export const stopFailActions = ['Reprogramar', 'Cancelar'] as const
export type StopFailAction = (typeof stopFailActions)[number]

export const isFailReason = (value: string): value is StopFailReason =>
  (stopFailReasons as ReadonlyArray<string>).includes(value)

export const isFailAction = (value: string): value is StopFailAction =>
  (stopFailActions as ReadonlyArray<string>).includes(value)

/** Longest idempotency key accepted (a UUID fits with room to spare). */
export const maxMarkIdLength = 100

/** Stored reason: the chosen one, plus the note for "Otro". */
export const reasonText = (reason: StopFailReason, note?: string | null) => {
  const text = note?.trim()
  return reason === 'Otro' && text ? `Otro: ${text.slice(0, 200)}` : reason
}

/**
 * Moment a mark happened: the client's offline timestamp when it is a valid
 * date not in the future, otherwise the server's `now`.
 */
export function effectiveMarkedAt(
  markedAt: Date | null | undefined,
  now: Date,
) {
  if (!markedAt || Number.isNaN(markedAt.getTime())) return now
  return markedAt.getTime() > now.getTime() ? now : markedAt
}

/**
 * Day a rescheduled order is retried: the day after the plan's, or the next
 * delivery day for an order placed now when that is later.
 */
export function rescheduleDate(
  planDate: string,
  now: Date,
  cutoff: string,
  timeZone: string,
) {
  const next = addDays(planDate, 1)
  const fresh = deliveryDateFor(now, cutoff, timeZone)
  return fresh > next ? fresh : next
}

type SummaryStop = {
  status: 'Pendiente' | 'Entregado' | 'No entregado'
  totalCents: number
  cashReportedCents: number | null
  settledAt: Date | null
}

export type RunSummary = {
  delivered: number
  failed: number
  pending: number
  /** Delivered orders whose cash and stock are not posted yet (drawer was closed). */
  unsettled: number
  /** Total of the delivered orders: what should have come back. */
  expectedCents: number
  /** Cash the rider declared across delivered stops (total when not declared). */
  reportedCents: number
  /** Cash already in the warehouse drawer from this run's delivered stops. */
  collectedCents: number
}

/** Closing figures of one run. */
export function runSummary(stops: ReadonlyArray<SummaryStop>): RunSummary {
  const delivered = stops.filter((stop) => stop.status === 'Entregado')
  const sum = (
    rows: ReadonlyArray<SummaryStop>,
    pick: (s: SummaryStop) => number,
  ) => rows.reduce((acc, row) => acc + pick(row), 0)
  return {
    delivered: delivered.length,
    failed: stops.filter((stop) => stop.status === 'No entregado').length,
    pending: stops.filter((stop) => stop.status === 'Pendiente').length,
    unsettled: delivered.filter((stop) => !stop.settledAt).length,
    expectedCents: sum(delivered, (stop) => stop.totalCents),
    reportedCents: sum(
      delivered,
      (stop) => stop.cashReportedCents ?? stop.totalCents,
    ),
    collectedCents: sum(
      delivered.filter((stop) => stop.settledAt),
      (stop) => stop.totalCents,
    ),
  }
}
