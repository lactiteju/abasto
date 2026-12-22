import type { Branch, DeliveryQuote } from '@abasto/store-contracts';
import { currentAnswer, deliveryBody, deliveryHint, destinationPoint, otherDestination, phoneValue, quoteRequestId, resolveDestination } from './destination';

const branch = (id: string, over: Partial<Branch> = {}): Branch => ({
  id, name: `Sucursal ${id}`, address: `Calle ${id} 123, Centro`, hours: '', point: { lat: 19.4, lng: -99.1 }, photoUrl: null, nearestWarehouse: null, ...over,
});
const quote: DeliveryQuote = { distanceKm: 3, inRange: true, feeCents: 5000, maxKm: 10, deliveryDate: '2026-12-22', cutoff: '18:00' };
const gps = { lat: 20.6, lng: -103.3 };
const fields = { address: 'Av. Escrita 45', references: 'Portón verde', phone: '33 1234 5678' };

describe('default destination', () => {
  it('preselects the only branch', () => {
    const only = branch('a');
    expect(resolveDestination(null, [only])).toEqual({ kind: 'branch', branch: only });
  });
  it('selects nothing with several branches', () => {
    expect(resolveDestination(null, [branch('a'), branch('b')])).toEqual({ kind: 'none' });
  });
  it('is the typed address without branches or while they are unknown', () => {
    expect(resolveDestination(null, [])).toEqual({ kind: 'other' });
    expect(resolveDestination(null, undefined)).toEqual({ kind: 'other' });
  });
  it('keeps an explicit choice', () => {
    const second = branch('b');
    expect(resolveDestination('b', [branch('a'), second])).toEqual({ kind: 'branch', branch: second });
    expect(resolveDestination(otherDestination, [branch('a')])).toEqual({ kind: 'other' });
  });
  it('falls back to the default when the chosen branch is gone', () => {
    expect(resolveDestination('x', [branch('a'), branch('b')])).toEqual({ kind: 'none' });
  });
});

describe('order delivery block', () => {
  it('uses the address and point of the branch, not the typed or device ones', () => {
    const destination = resolveDestination(null, [branch('a')]);
    expect(deliveryBody(destination, fields, gps, quote, 20000)).toEqual({
      address: 'Calle a 123, Centro', references: 'Portón verde', phone: '3312345678', lat: 19.4, lng: -99.1, cashTenderedCents: 20000,
    });
  });
  it('uses the typed address and the device point for another address', () => {
    expect(deliveryBody({ kind: 'other' }, fields, gps, quote)).toEqual({
      address: 'Av. Escrita 45', references: 'Portón verde', phone: '3312345678', ...gps,
    });
  });
  it('is null without a destination, a point or a quote in range', () => {
    const pinless = resolveDestination(null, [branch('a', { point: null })]);
    expect(destinationPoint(pinless, gps)).toBeNull();
    expect(deliveryBody(pinless, fields, gps, quote)).toBeNull();
    expect(deliveryBody({ kind: 'none' }, fields, gps, quote)).toBeNull();
    expect(deliveryBody({ kind: 'other' }, fields, null, quote)).toBeNull();
    expect(deliveryBody({ kind: 'other' }, fields, gps, null)).toBeNull();
    expect(deliveryBody({ kind: 'other' }, fields, gps, { ...quote, inRange: false, feeCents: null })).toBeNull();
  });
});

describe('stale quotes', () => {
  const id = quoteRequestId('w1', gps, 0);
  it('has no key without a warehouse or a point', () => {
    expect(quoteRequestId(undefined, gps, 0)).toBeNull();
    expect(quoteRequestId('w1', null, 0)).toBeNull();
  });
  it('keeps only the answer of the current destination, warehouse and attempt', () => {
    const answer = { requestId: id!, quote };
    expect(currentAnswer(answer, id)).toBe(answer);
    expect(currentAnswer(answer, quoteRequestId('w2', gps, 0))).toBeNull();
    expect(currentAnswer(answer, quoteRequestId('w1', { lat: 19.4, lng: -99.1 }, 0))).toBeNull();
    expect(currentAnswer(answer, quoteRequestId('w1', gps, 1))).toBeNull();
    expect(currentAnswer(answer, null)).toBeNull();
  });
});

describe('phone', () => {
  it('starts with the registered one', () => {
    expect(phoneValue(null, '3312345678')).toBe('3312345678');
    expect(phoneValue(null, undefined)).toBe('');
  });
  it('never overwrites what the customer typed, even when cleared', () => {
    expect(phoneValue('55', '3312345678')).toBe('55');
    expect(phoneValue('', '3312345678')).toBe('');
  });
});

describe('hint while delivery is not ready', () => {
  it('says what is missing for each destination', () => {
    expect(deliveryHint({ kind: 'none' })).toBe('Elige a dónde llevamos tu pedido.');
    expect(deliveryHint(resolveDestination(null, [branch('a', { point: null })]))).toBe('Marca tu sucursal en el mapa para calcular el envío.');
    expect(deliveryHint(resolveDestination(null, [branch('a')]))).toBe('Revisa tu teléfono y el envío a tu sucursal.');
    expect(deliveryHint({ kind: 'other' })).toBe('Escribe tu dirección y teléfono y usa tu ubicación para calcular el envío.');
  });
});
