/// <reference types="jest" />
import type { RiderToday } from '@abasto/store-contracts';
import { applyConfirmed } from './confirm-mark';
import { connectionLine } from './connection';
import { mapPadding } from './map-padding';
import {
  deliveredMark, enqueue, failedMark, isHeld, latestUndoable, releaseHolds, releaseMarks, undoMark, UNDO_WINDOW_MS, undoable, undoText, visitedMark,
} from './mark-queue';
import { urgentNotice } from './notice';
import { applyPending, buildOuting } from './outing';
import { buildMapView, legBounds } from './map-data';
import { durationText, outingIds, startState, startSummary } from './start';
import { createUndoClock } from './undo-clock';
import { endSummary } from './summary';

const stop = (id: string, position: number) => ({
  id, position, status: 'Pendiente' as const, orderId: `o-${id}`, customerName: `Cliente ${id}`, address: 'Calle 1', references: '', phone: '1',
  latitude: 19, longitude: -103, totalCents: 10000, cashTenderedCents: null, cashReportedCents: null, reason: null, markedAt: null,
  lines: [{ productName: 'Arroz', presentationName: 'Caja', quantity: 2 }],
});
const point = { id: 'p1', position: 1, latitude: 1, longitude: 2, label: 'Uno', visited: false, visitedAt: null };
const today: RiderToday = {
  date: '2026-12-22', serverTime: '2026-12-22T10:00:00Z', active: true,
  route: { assignmentId: 'as1', startedAt: '2026-12-22T08:00:00Z', warehouse: { name: 'C', latitude: null, longitude: null }, route: { id: 'rt', name: 'Ruta', color: '#abcdef', path: null, distanceKm: 4, durationMin: 20, points: [point] } },
  runs: [{ runId: 'r1', date: '2026-12-22', color: '#123456', path: null, distanceKm: 3, durationMin: 10, stops: [stop('a', 0), stop('b', 1), stop('c', 2)], warehouse: { name: 'C', latitude: 19, longitude: -103 } }],
};
const at = new Date(2026, 11, 22, 14, 14).getTime();

describe('connection line', () => {
  const base = { offline: false, unsent: 0, updatedAt: at };
  it('covers the four states', () => {
    expect(connectionLine({ ...base, offline: true, unsent: 2 })).toBe('Sin señal · 2 por enviar');
    expect(connectionLine({ ...base, offline: true })).toBe('Sin señal · datos de 2:14 p.m.');
    expect(connectionLine({ ...base, unsent: 2 })).toBe('Enviando 2…');
    expect(connectionLine(base)).toBe('Actualizado 2:14 p.m.');
  });
  it('formats noon, midnight and missing data', () => {
    expect(connectionLine({ ...base, updatedAt: new Date(2026, 0, 1, 0, 5).getTime() })).toBe('Actualizado 12:05 a.m.');
    expect(connectionLine({ ...base, updatedAt: new Date(2026, 0, 1, 12, 0).getTime() })).toBe('Actualizado 12:00 p.m.');
    expect(connectionLine({ ...base, updatedAt: 0 })).toBe('Actualizando…');
    expect(connectionLine({ ...base, offline: true, updatedAt: 0 })).toBe('Sin señal');
  });
});

describe('undo window', () => {
  const mark = undoable(deliveredMark('a', 10000, new Date(1000), 'm1'), { number: 3, name: 'Ana' }, 1000);
  it('holds for 6 seconds, out of the request', () => {
    expect(UNDO_WINDOW_MS).toBe(6000);
    expect(isHeld(mark, 1000)).toBe(true);
    expect(isHeld(mark, 6999)).toBe(true);
    expect(isHeld(mark, 7000)).toBe(false);
    expect(mark.request).not.toHaveProperty('sendAfter');
    expect(mark.request).toMatchObject({ markedAt: new Date(1000).toISOString() });
  });
  it('never holds longer when the clock moves back, nor marks from older builds', () => {
    expect(isHeld(mark, 999)).toBe(false);
    expect(isHeld(deliveredMark('a', 1), 0)).toBe(false);
  });
  it('undoes only while held and keeps order', () => {
    const later = undoable(failedMark('b', 'No quiso', null, new Date(2000), 'm2'), { number: 4, name: 'Beto' }, 2000);
    const queue = enqueue(enqueue([], mark), later);
    expect(undoMark(queue, 'm2', 3000).map(m => m.markId)).toEqual(['m1']);
    expect(undoMark(queue, 'm1', 7000)).toEqual(queue);
    expect(latestUndoable(queue)?.markId).toBe('m2');
    expect(releaseMarks(queue, [queue[0]!.markId]).map(m => m.sendAfter)).toEqual([undefined, 8000]);
    expect(releaseHolds(queue).map(m => [m.markId, m.sendAfter])).toEqual([['m1', undefined], ['m2', undefined]]);
  });
  it('says what was marked', () => {
    expect(undoText(mark)).toBe('Parada 3 entregada');
    expect(undoText(failedMark('b', 'No quiso', null))).toBe('Parada no entregada');
    expect(undoText(undoable(visitedMark('p'), { number: 1, name: 'Uno' }))).toBe('Parada 1 visitada');
  });
});

describe('undo clock', () => {
  it('closes each window in turn, never later than six seconds, wherever the phone clock goes', () => {
    let elapsed = 0;
    const clock = createUndoClock(() => elapsed);
    const first = undoable(deliveredMark('a', 100, new Date(0), 'm1'), { number: 1, name: 'A' }, 10_000);
    const second = undoable(deliveredMark('b', 100, new Date(0), 'm2'), { number: 2, name: 'B' }, 9_000);
    expect(clock.next([first], 10_000)).toEqual({ ids: ['m1'], delay: 6_000 });
    elapsed = 3_000;
    // The phone's clock went back 3 s and another mark arrived.
    expect(clock.next([first, second], 9_000)).toEqual({ ids: ['m1'], delay: 3_000 });
    elapsed = 6_000;
    expect(clock.next([second], 12_000)).toEqual({ ids: ['m2'], delay: 3_000 });
    expect(clock.next([], 12_000)).toBeNull();
  });
  it('releases at once a mark whose window ended while the app was closed', () => {
    const old = undoable(deliveredMark('a', 100, new Date(0), 'm1'), { number: 1, name: 'A' }, 0);
    expect(createUndoClock(() => 0).next([old], 60_000)).toEqual({ ids: ['m1'], delay: 0 });
  });
});

describe('confirmed mark in the cache', () => {
  it('writes a delivery, a failure and a visit', () => {
    const delivered = applyConfirmed(today, deliveredMark('a', 9000, new Date(0), 'm1'));
    expect(delivered.runs[0]?.stops[0]).toMatchObject({ status: 'Entregado', cashReportedCents: 9000, markedAt: new Date(0).toISOString() });
    expect(delivered.runs[0]?.stops[1]?.status).toBe('Pendiente');
    expect(applyConfirmed(today, failedMark('b', 'No quiso', null)).runs[0]?.stops[1]).toMatchObject({ status: 'No entregado', reason: 'No quiso' });
    expect(applyConfirmed(today, visitedMark('p1', new Date(0))).route?.route?.points[0]).toMatchObject({ visited: true, visitedAt: new Date(0).toISOString() });
    expect(today.runs[0]?.stops[0]?.status).toBe('Pendiente');
  });
});

describe('start gate', () => {
  const ids = outingIds(today);
  it('asks until this phone started one of the ids or something is marked', () => {
    expect(ids).toEqual(['r1', 'as1']);
    expect(startState(true, ids, [], false)).toBe('ask');
    expect(startState(true, [...ids, 'r2'], ['r1'], false)).toBe('started');
    expect(startState(true, ids, [], true)).toBe('started');
    expect(startState(true, ids, ['old'], false)).toBe('ask');
    expect(startState(false, ids, ['r1'], true)).toBe('off');
  });
  it('summarises stops, distance, time and cash', () => {
    expect(startSummary(today, buildOuting(today))).toEqual({ stops: 4, distanceKm: 7, durationMin: 30, cashCents: 30000 });
  });
});

describe('leg to a stop', () => {
  const view = { paths: { type: 'FeatureCollection' as const, features: [] }, framing: [], warehouse: [-100.2, 18.8] as [number, number],
    pins: [{ key: 'stop:a', label: '1', color: '#000', status: 'Pendiente' as const, selected: true, coordinate: [-100, 19] as [number, number] }] };
  it('goes from the rider, else the warehouse, to the pin', () => {
    expect(legBounds(view, 'stop:a', { latitude: 19.1, longitude: -100.1, accuracy: null })).toEqual([-100.1, 19, -100, 19.1]);
    expect(legBounds(view, 'stop:a', null)).toEqual([-100.2, 18.8, -100, 19]);
    expect(legBounds({ ...view, warehouse: null }, 'stop:a', null)).toEqual([-100, 19, -100, 19]);
    expect(legBounds(view, 'stop:gone', null)).toBeNull();
  });
});

describe('route duration', () => {
  it('reads in hours and minutes', () => {
    expect([45, 60, 95, 0.2].map(durationText)).toEqual(['45 min', '1 h', '1 h 35 min', '0 min']);
  });
});

describe('map pins', () => {
  it('draws the selected pin last, above others at the same place', () => {
    const outing = buildOuting(today);
    const [first] = outing.items;
    const { pins } = buildMapView(outing, first!.key);
    expect(pins).toHaveLength(outing.items.length);
    expect(pins.at(-1)).toMatchObject({ label: String(first!.number), selected: true });
  });
});

describe('end summary', () => {
  it('counts results and uses the queued cash offline', () => {
    const outing = applyPending(buildOuting(today), [
      { kind: 'stop', targetId: 'a', status: 'Entregado', cashReportedCents: 9000 },
      { kind: 'stop', targetId: 'b', status: 'No entregado', reason: 'No quiso' },
      { kind: 'point', targetId: 'p1' },
    ]);
    expect(endSummary(outing.items)).toEqual({ delivered: 1, failed: 1, visited: 1, cashCents: 9000 });
    expect(outing.items[0]?.lines).toHaveLength(1);
  });
  it('tolerates cached stops without lines', () => {
    const old = { ...today, runs: [{ ...today.runs[0]!, stops: [{ ...stop('a', 0), lines: undefined as never }] }] };
    expect(buildOuting(old).items[0]?.lines).toEqual([]);
  });
});

describe('most urgent notice', () => {
  const marks = [{ id: 'm1', message: 'Parada 1: no' }, { id: 'm2', message: 'Parada 2: no' }];
  it('orders refused mark, refused sale, location', () => {
    expect(urgentNotice(marks, ['venta'], true)).toEqual({ kind: 'mark', id: 'm1', message: 'Parada 1: no' });
    expect(urgentNotice([], ['venta'], true)).toEqual({ kind: 'sale', message: 'venta' });
    expect(urgentNotice([], [], true)).toEqual({ kind: 'location' });
    expect(urgentNotice([], [], false)).toBeNull();
  });
});

describe('map padding', () => {
  it('follows the overlays and never exceeds the viewport', () => {
    expect(mapPadding({ width: 390, height: 800 }, 80, 300)).toEqual({ top: 104, bottom: 324, left: 40, right: 40 });
    const tight = mapPadding({ width: 60, height: 300 }, 200, 400);
    expect(tight.top + tight.bottom).toBeLessThanOrEqual(220);
    expect(tight.left + tight.right).toBeLessThanOrEqual(60);
  });
});
