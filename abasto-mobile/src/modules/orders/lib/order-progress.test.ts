/// <reference types="jest" />
import type { StoreOrder } from '@abasto/store-contracts';
import { orderHeadline, orderSteps } from './order-progress';

const now = new Date('2026-12-21T18:00:00Z'); // Monday noon in Mexico City
const delivery: NonNullable<StoreOrder['delivery']> = {
  status: 'Pendiente', address: 'Av. Juárez 120', references: '', phone: '7240000000', feeCents: 3000, distanceKm: 1,
  cashTenderedCents: null, deliveryDate: '2026-12-21', cancelableUntil: '2026-12-21T02:00:00Z',
  riderName: null, assignedAt: null, onTheWayAt: null, deliveredAt: null,
};
const pickup: StoreOrder = {
  id: '9c3fd81c-0000-0000-0000-000000000000', warehouseId: 'w', warehouseName: 'Tejupilco', status: 'Reservado', fulfillment: 'pickup', delivery: null,
  totalCents: 100, notes: '', createdAt: '2026-12-21T17:41:00Z', expiresAt: '2026-12-23T17:41:00Z', pickedUpAt: null, lines: [],
};
const delivered = (patch: Partial<typeof delivery>, status: StoreOrder['status'] = 'Reservado'): StoreOrder => ({ ...pickup, status, fulfillment: 'delivery', delivery: { ...delivery, ...patch } });

describe('orderHeadline', () => {
  it('names the delivery day relative to today', () => {
    expect(orderHeadline(delivered({}), now)).toMatchObject({ title: 'Llega hoy', detail: 'Aún sin repartidor asignado' });
    expect(orderHeadline(delivered({ deliveryDate: '2026-12-22' }), now).title).toBe('Llega mañana');
    expect(orderHeadline(delivered({ deliveryDate: '2026-12-23' }), now).title).toBe('Llega el miércoles 23 de diciembre');
  });
  it('does not promise a day that already passed', () => {
    expect(orderHeadline(delivered({ deliveryDate: '2026-12-20' }), now)).toMatchObject({ title: 'Entrega pendiente', detail: 'Era para el domingo 20 de diciembre' });
  });
  it('names the rider once assigned and on the way', () => {
    expect(orderHeadline(delivered({ riderName: 'Luis' }), now).detail).toBe('Lo lleva Luis');
    expect(orderHeadline(delivered({ status: 'En camino', riderName: 'Luis' }), now)).toMatchObject({ title: 'Va en camino', detail: 'Lo lleva Luis' });
  });
  it('tells a pickup customer the deadline and the warehouse', () => {
    expect(orderHeadline(pickup, now)).toMatchObject({ title: 'Recoge hasta el miércoles 23 de diciembre', detail: 'Antes de las 11:41 a.m. en almacén Tejupilco' });
    expect(orderHeadline({ ...pickup, expiresAt: '2026-12-22T00:30:00Z' }, now).title).toBe('Recoge hoy');
  });
  it('closes finished orders', () => {
    expect(orderHeadline({ ...pickup, status: 'Recogido', pickedUpAt: '2026-12-20T18:00:00Z' }, now)).toMatchObject({ title: 'Recogido', detail: 'El domingo 20 de diciembre' });
    expect(orderHeadline(delivered({ deliveredAt: '2026-12-21T17:00:00Z' }, 'Recogido'), now)).toMatchObject({ title: 'Entregado', detail: 'Hoy' });
    expect(orderHeadline({ ...pickup, status: 'Cancelado' }, now).title).toBe('Cancelado');
    expect(orderHeadline({ ...pickup, status: 'Vencido', expiresAt: '2026-12-20T18:00:00Z' }, now)).toMatchObject({ title: 'Venció sin recogerse', detail: 'El domingo 20 de diciembre' });
  });
});

describe('orderSteps', () => {
  it('marks reached steps and the current one from the timestamps', () => {
    const steps = orderSteps(delivered({ assignedAt: '2026-12-21T17:50:00Z', riderName: 'Luis' }));
    expect(steps.map(step => step.state)).toEqual(['done', 'done', 'current', 'next']);
  });
  it('has no steps for pickup or closed-without-delivery orders', () => {
    expect(orderSteps(pickup)).toEqual([]);
    expect(orderSteps(delivered({}, 'Cancelado'))).toEqual([]);
  });
  it('completes every step once delivered', () => {
    const at = '2026-12-21T17:50:00Z';
    expect(orderSteps(delivered({ status: 'Entregado', assignedAt: at, onTheWayAt: at, deliveredAt: at }, 'Recogido')).every(step => step.state === 'done')).toBe(true);
  });
});
