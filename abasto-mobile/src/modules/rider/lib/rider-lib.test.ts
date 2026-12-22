/// <reference types="jest" />
import type { RiderToday } from '@abasto/store-contracts';
import { appendFixes, MAX_BUFFERED, nextBatch, type Fix } from './location-buffer';
import { classifyFailure, deliveredMark, enqueue, failedMark, toPendingMarks, visitedMark } from './mark-queue';
import { centsToInput, changeDue, formatMoney, parseMoneyToCents } from './money';
import { googleMapsUrl, telUrl, wazeUrl } from './nav-links';
import { applyPending, buildOuting, nextItem, progress } from './outing';

const stop = (id: string, position: number, status: 'Pendiente' | 'Entregado' = 'Pendiente') => ({
  id, position, status, orderId: `o-${id}`, customerName: `Cliente ${id}`, address: 'Calle 1', references: '', phone: '555 123',
  latitude: 19.1, longitude: -103.2, totalCents: 19750, cashTenderedCents: 50000, cashReportedCents: null, reason: null, markedAt: null, lines: [],
});

const today = (overrides: Partial<RiderToday> = {}): RiderToday => ({
  date: '2026-12-21', serverTime: '2026-12-21T10:00:00Z', route: null, active: true,
  runs: [{ runId: 'r1', date: '2026-12-21', color: '#123456', path: { type: 'LineString', coordinates: [[-103.2, 19.1], [-103.3, 19.2]] }, distanceKm: 3, durationMin: 10, stops: [stop('b', 1), stop('a', 0)], warehouse: { name: 'Centro', latitude: 19, longitude: -103 } }],
  ...overrides,
});

describe('money', () => {
  it('parses and formats amounts', () => {
    expect(parseMoneyToCents('$1,234.50')).toBe(123450);
    expect(parseMoneyToCents('197.5')).toBe(19750);
    expect(parseMoneyToCents('')).toBeNull();
    expect(parseMoneyToCents('12.345')).toBeNull();
    expect(parseMoneyToCents('abc')).toBeNull();
    expect(centsToInput(19750)).toBe('197.50');
    expect(centsToInput(20000)).toBe('200');
    expect(formatMoney(19750)).toContain('197.50');
  });
  it('computes the change only when the customer pays with more', () => {
    expect(changeDue(50000, 19750)).toBe(30250);
    expect(changeDue(19750, 19750)).toBeNull();
    expect(changeDue(null, 19750)).toBeNull();
  });
});

describe('outing', () => {
  it('orders stops by position and numbers them', () => {
    const outing = buildOuting(today());
    expect(outing.items.map(item => [item.id, item.number])).toEqual([['a', 1], ['b', 2]]);
    expect(outing.paths).toHaveLength(1);
    expect(outing.warehouse).toEqual({ name: 'Centro', latitude: 19, longitude: -103 });
  });
  it('flattens a route (model A) with visited points', () => {
    const outing = buildOuting(today({ runs: [], route: { assignmentId: 'x', startedAt: '2026-12-21T08:00:00Z', warehouse: { name: 'C', latitude: null, longitude: null }, route: { id: 'rt', name: 'Ruta', color: '#abcdef', path: null, distanceKm: null, durationMin: null, points: [
      { id: 'p2', position: 2, latitude: 1, longitude: 2, label: 'Dos', visited: false, visitedAt: null },
      { id: 'p1', position: 1, latitude: 1, longitude: 2, label: 'Uno', visited: true, visitedAt: '2026-12-21T09:00:00Z' },
    ] } } }));
    expect(outing.items.map(item => [item.key, item.status])).toEqual([['point:p1', 'Visitado'], ['point:p2', 'Pendiente']]);
    expect(nextItem(outing)?.id).toBe('p2');
    expect(outing.warehouse).toBeNull();
  });
  it('shows queued marks as done and advances the next stop', () => {
    const outing = buildOuting(today());
    const queued = applyPending(outing, toPendingMarks([deliveredMark('a', 19750)]));
    expect(progress(queued)).toEqual({ done: 1, total: 2 });
    expect(nextItem(queued)?.id).toBe('b');
    const failed = applyPending(queued, toPendingMarks([failedMark('b', 'No estaba', null)]));
    expect(failed.items[1]).toMatchObject({ status: 'No entregado', reason: 'No estaba' });
    expect(nextItem(failed)).toBeNull();
  });
});

describe('mark queue', () => {
  it('keeps one idempotent mark per target, replacing older ones', () => {
    const first = deliveredMark('a', 100, new Date('2026-12-21T10:00:00Z'), 'm1');
    const second = failedMark('a', 'Otro', ' tarde ', new Date('2026-12-21T10:05:00Z'), 'm2');
    const queue = enqueue(enqueue([], first), second);
    expect(queue).toHaveLength(1);
    expect(queue[0]?.markId).toBe('m2');
    expect(queue[0]?.request).toMatchObject({ status: 'No entregado', note: 'tarde', markedAt: '2026-12-21T10:05:00.000Z' });
    expect(enqueue(queue, visitedMark('a'))).toHaveLength(2);
  });
  it('drops the note unless the reason is Otro', () => {
    expect(failedMark('a', 'No quiso', 'x').request).toMatchObject({ note: null });
  });
  it('retries transport errors and refuses the rest', () => {
    expect(classifyFailure('network', 0)).toBe('retry');
    expect(classifyFailure('unauthorized', 401)).toBe('retry');
    expect(classifyFailure('unexpected', 503)).toBe('retry');
    expect(classifyFailure('conflict', 409)).toBe('rejected');
    expect(classifyFailure('not_found', 404)).toBe('rejected');
  });
});

describe('location buffer', () => {
  const fix = (index: number): Fix => ({ latitude: 19, longitude: -103, accuracy: 10, recordedAt: new Date(index * 1000).toISOString() });
  it('caps the buffer and batches 100 at a time', () => {
    const buffer = appendFixes([], Array.from({ length: MAX_BUFFERED + 5 }, (_, index) => fix(index)));
    expect(buffer).toHaveLength(MAX_BUFFERED);
    expect(buffer[0]?.recordedAt).toBe(fix(5).recordedAt);
    const { batch, rest } = nextBatch(buffer);
    expect(batch).toHaveLength(100);
    expect(rest).toHaveLength(MAX_BUFFERED - 100);
  });
});

describe('navigation links', () => {
  it('builds Google Maps, Waze and tel links', () => {
    expect(googleMapsUrl({ latitude: 19.1, longitude: -103.2 })).toContain('destination=19.1,-103.2');
    expect(wazeUrl({ latitude: 19.1, longitude: -103.2 })).toBe('https://waze.com/ul?ll=19.1,-103.2&navigate=yes');
    expect(telUrl('(555) 123-4567')).toBe('tel:5551234567');
  });
});
