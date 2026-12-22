import type { RiderToday } from '@abasto/store-contracts';
import { isDone, type Outing } from './outing';

export type StartState = 'off' | 'ask' | 'started';

/** Run ids and the assignment id: what "this outing was started" is remembered by. */
export const outingIds = (today: RiderToday) => [...today.runs.map(run => run.runId), ...(today.route ? [today.route.assignmentId] : [])];

/** Permissions and tracking wait for "Empezar ruta", unless the outing is already under way. */
export function startState(active: boolean, ids: readonly string[], started: readonly string[], anyMarked: boolean): StartState {
  if (!active) return 'off';
  return anyMarked || ids.some(id => started.includes(id)) ? 'started' : 'ask';
}

const known = (values: (number | null | undefined)[]) => {
  const numbers = values.filter((value): value is number => typeof value === 'number');
  return numbers.length ? numbers.reduce((sum, value) => sum + value, 0) : null;
};

/** "45 min", "1 h 35 min", "2 h". */
export function durationText(minutes: number) {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  return [hours ? `${hours} h` : null, rest || !hours ? `${rest} min` : null].filter(Boolean).join(' ');
}

export function startSummary(today: RiderToday, outing: Outing) {
  const legs = [...today.runs, ...(today.route?.route ? [today.route.route] : [])];
  return {
    stops: outing.items.length,
    distanceKm: known(legs.map(leg => leg.distanceKm)),
    durationMin: known(legs.map(leg => leg.durationMin)),
    cashCents: outing.items.filter(item => !isDone(item)).reduce((sum, item) => sum + (item.totalCents ?? 0), 0),
  };
}
