/// <reference types="jest" />
import type { StoreOrder } from '@abasto/store-contracts';
import { money } from '@/shared/presentations';
import { cancelDeadline, cancelTimerDelay, canCancel } from './cancel-window';
import { incidentCopy } from './incident-copy';
import { payLine } from './pay-line';
import { ordersPollInterval } from './polling';
import { canReorder, reorderLines } from './reorder';

const delivery = (extra: object = {}) => ({ status: 'Pendiente', cashTenderedCents: null, cancelableUntil: '2026-12-22T20:00:00Z', ...extra });
const order = (extra: object = {}) =>
  ({ status: 'Reservado', warehouseId: 'w1', totalCents: 12_000, delivery: null, lines: [], ...extra }) as unknown as StoreOrder;

describe('ordersPollInterval', () => {
  it('polls every 30 s with an order on the way', () => {
    expect(ordersPollInterval([order(), order({ delivery: delivery({ status: 'En camino' }) })])).toBe(30_000);
  });
  it('polls every 60 s with another open order', () => {
    expect(ordersPollInterval([order()])).toBe(60_000);
    expect(ordersPollInterval([order({ delivery: delivery() })])).toBe(60_000);
  });
  it('never polls otherwise', () => {
    expect(ordersPollInterval(undefined)).toBe(false);
    expect(ordersPollInterval([])).toBe(false);
    expect(ordersPollInterval([order({ status: 'Recogido', delivery: delivery({ status: 'En camino' }) }), order({ status: 'Cancelado' })])).toBe(false);
  });
});

describe('payLine', () => {
  it('says how much and when, by fulfillment', () => {
    expect(payLine(order())).toEqual({ pay: `Pagas ${money(12_000)} en efectivo al recoger`, change: null });
    expect(payLine(order({ delivery: delivery() }))).toEqual({ pay: `Pagas ${money(12_000)} en efectivo al recibir`, change: null });
  });
  it('adds the change only when the cash tendered is above the total', () => {
    expect(payLine(order({ delivery: delivery({ cashTenderedCents: 20_000 }) }))?.change).toBe(`Cambio: ${money(8_000)}`);
    expect(payLine(order({ delivery: delivery({ cashTenderedCents: 12_000 }) }))?.change).toBeNull();
  });
  it('is absent for closed orders', () => {
    for (const status of ['Recogido', 'Cancelado', 'Vencido']) expect(payLine(order({ status }))).toBeNull();
  });
});

describe('reorder', () => {
  const line = (presentationId: string | null | undefined, quantity: number) => ({ presentationId, quantity });
  it('sums lines sharing a presentation and skips lines without an id', () => {
    expect(reorderLines(order({ lines: [line('a', 2), line(null, 5), line('a', 3), line(undefined, 1), line('b', 1)] }).lines))
      .toEqual([{ presentationId: 'a', quantity: 5 }, { presentationId: 'b', quantity: 1 }]);
  });
  it('is offered only for closed orders with an id and a known warehouse', () => {
    const closed = order({ status: 'Recogido', lines: [line('a', 1)] });
    expect(canReorder(closed, [{ id: 'w1' }])).toBe(true);
    expect(canReorder(closed, [{ id: 'w2' }])).toBe(false);
    expect(canReorder(order({ status: 'Vencido', lines: [line(undefined, 1)] }), [{ id: 'w1' }])).toBe(false);
    expect(canReorder(order({ lines: [line('a', 1)] }), [{ id: 'w1' }])).toBe(false);
  });
});

describe('cancel window', () => {
  const until = Date.parse('2026-12-22T20:00:00Z');
  const open = order({ delivery: delivery() });
  it('closes when the deadline passes', () => {
    expect(canCancel(open, until - 1)).toBe(true);
    expect(canCancel(open, until)).toBe(false);
  });
  it('keeps the other rules', () => {
    expect(canCancel(order(), until + 1)).toBe(true);
    expect(canCancel(order({ status: 'Recogido' }), 0)).toBe(false);
    expect(canCancel(order({ delivery: delivery({ status: 'En camino' }) }), 0)).toBe(false);
  });
  it('shows a deadline only for a cancelable delivery', () => {
    expect(cancelDeadline(open, until - 1)).toBe('2026-12-22T20:00:00Z');
    expect(cancelDeadline(open, until)).toBeNull();
    expect(cancelDeadline(order(), 0)).toBeNull();
  });
  it('waits until the deadline, capped to the setTimeout limit', () => {
    expect(cancelTimerDelay(open, until - 5_000, until - 5_000)).toBe(5_000);
    // The order changed with the screen open: the wait counts from now, not from when it was judged.
    expect(cancelTimerDelay(open, until - 3_600_000, until - 1_000)).toBe(1_000);
    expect(cancelTimerDelay(open, until - 3_600_000, until + 1_000)).toBe(0);
    expect(cancelTimerDelay(open, until - 3_000_000_000, until - 3_000_000_000)).toBe(2_147_483_647);
    expect(cancelTimerDelay(open, until, until)).toBeNull();
    expect(cancelTimerDelay(order(), 0, 0)).toBeNull();
  });
});

describe('incidentCopy', () => {
  it('matches the fulfillment', () => {
    expect(JSON.stringify(incidentCopy(true))).not.toMatch(/recog|recolec/i);
    expect(incidentCopy(true).when).toBe('Entregado');
    expect(incidentCopy(false).when).toBe('Recogido');
  });
});
