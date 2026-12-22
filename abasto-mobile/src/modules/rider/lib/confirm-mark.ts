import type { RiderToday } from '@abasto/store-contracts';
import type { QueuedMark } from './mark-queue';

/** `rider/today` as the server leaves it after accepting `mark`, so the stop never flashes back to pending. */
export function applyConfirmed(today: RiderToday, mark: QueuedMark): RiderToday {
  if (mark.kind === 'point') {
    const { route } = today;
    if (!route?.route) return today;
    const points = route.route.points.map(point => (point.id === mark.targetId ? { ...point, visited: true, visitedAt: mark.request.visitedAt ?? null } : point));
    return { ...today, route: { ...route, route: { ...route.route, points } } };
  }
  const { request } = mark;
  const result = request.status === 'Entregado'
    ? { status: request.status, cashReportedCents: request.cashReportedCents ?? 0, reason: null }
    : { status: request.status, cashReportedCents: null, reason: request.reason };
  return {
    ...today,
    runs: today.runs.map(run => ({ ...run, stops: run.stops.map(stop => (stop.id === mark.targetId ? { ...stop, ...result, markedAt: request.markedAt ?? null } : stop)) })),
  };
}
