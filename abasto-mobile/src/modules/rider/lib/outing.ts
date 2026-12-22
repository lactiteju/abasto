import type { RiderFailReason, RiderToday } from '@abasto/store-contracts';

export type OutingLine = RiderToday['runs'][number]['stops'][number]['lines'][number];

export type ItemStatus = 'Pendiente' | 'Entregado' | 'No entregado' | 'Visitado';

/** One thing to visit: a delivery stop (model B) or a route point (model A). */
export type OutingItem = {
  /** Unique across stops and points (`stop:<id>` / `point:<id>`). */
  key: string;
  kind: 'stop' | 'point';
  id: string;
  /** 1-based number shown on the map and in the list. */
  number: number;
  title: string;
  address: string;
  references: string;
  phone: string;
  latitude: number;
  longitude: number;
  status: ItemStatus;
  totalCents: number | null;
  cashTenderedCents: number | null;
  cashReportedCents: number | null;
  /** Products to hand over; empty for points. */
  lines: readonly OutingLine[];
  reason: string | null;
  color: string;
};

export type OutingPath = { id: string; color: string; coordinates: readonly (readonly number[])[] };

export type Outing = {
  paths: OutingPath[];
  items: OutingItem[];
  warehouse: { name: string; latitude: number; longitude: number } | null;
  active: boolean;
};

/** A mark waiting to be sent, as far as the screen is concerned. */
export type PendingMark =
  | { kind: 'stop'; targetId: string; status: 'Entregado'; cashReportedCents: number }
  | { kind: 'stop'; targetId: string; status: 'No entregado'; reason: RiderFailReason }
  | { kind: 'point'; targetId: string };

const warehousePin = (pin: { name: string; latitude: number | null; longitude: number | null }) =>
  pin.latitude === null || pin.longitude === null ? null : { name: pin.name, latitude: pin.latitude, longitude: pin.longitude };

/** Flattens `rider/today` (route points and delivery runs) into one ordered list plus the paths to draw. */
export function buildOuting(today: RiderToday): Outing {
  const paths: OutingPath[] = [];
  const items: OutingItem[] = [];
  let warehouse: Outing['warehouse'] = null;

  for (const run of today.runs) {
    warehouse ??= warehousePin(run.warehouse);
    if (run.path) paths.push({ id: `run:${run.runId}`, color: run.color, coordinates: run.path.coordinates });
    for (const stop of [...run.stops].sort((a, b) => a.position - b.position)) {
      items.push({
        key: `stop:${stop.id}`, kind: 'stop', id: stop.id, number: items.length + 1,
        title: stop.customerName, address: stop.address, references: stop.references, phone: stop.phone,
        latitude: stop.latitude, longitude: stop.longitude, status: stop.status,
        totalCents: stop.totalCents, cashTenderedCents: stop.cashTenderedCents,
        cashReportedCents: stop.cashReportedCents,
        // A cache persisted by an older build has no lines and is not parsed again.
        lines: stop.lines ?? [], reason: stop.reason, color: run.color,
      });
    }
  }

  const route = today.route;
  if (route) {
    warehouse ??= warehousePin(route.warehouse);
    const color = route.route?.color ?? '#a8173f';
    if (route.route?.path) paths.push({ id: `route:${route.route.id}`, color, coordinates: route.route.path.coordinates });
    for (const point of [...(route.route?.points ?? [])].sort((a, b) => a.position - b.position)) {
      items.push({
        key: `point:${point.id}`, kind: 'point', id: point.id, number: items.length + 1,
        title: point.label || `Punto ${items.length + 1}`, address: '', references: '', phone: '',
        latitude: point.latitude, longitude: point.longitude, status: point.visited ? 'Visitado' : 'Pendiente',
        totalCents: null, cashTenderedCents: null,
        cashReportedCents: null, lines: [], reason: null, color,
      });
    }
  }
  return { paths, items, warehouse, active: today.active };
}

/** Shows queued marks as already done, so the rider sees the result before the signal returns. */
export function applyPending(outing: Outing, pending: readonly PendingMark[]): Outing {
  if (!pending.length) return outing;
  const byKey = new Map(pending.map(mark => [`${mark.kind}:${mark.targetId}`, mark]));
  return {
    ...outing,
    items: outing.items.map((item): OutingItem => {
      const mark = byKey.get(item.key);
      if (!mark || item.status !== 'Pendiente') return item;
      if (mark.kind === 'point') return { ...item, status: 'Visitado' };
      return mark.status === 'Entregado' ? { ...item, status: 'Entregado', cashReportedCents: mark.cashReportedCents } : { ...item, status: 'No entregado', reason: mark.reason };
    }),
  };
}

export const isDone = (item: OutingItem) => item.status !== 'Pendiente';

export const progress = (outing: Outing) => ({ done: outing.items.filter(isDone).length, total: outing.items.length });

/** The next item to visit: the first one still pending, in route order. */
export const nextItem = (outing: Outing): OutingItem | null => outing.items.find(item => !isDone(item)) ?? null;
