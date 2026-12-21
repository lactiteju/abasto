/// <reference types="jest" />
import type { RiderLoadItem } from '@abasto/store-contracts';
import { buildSale, maxQuantity, priceCart, unitPrice, withPending } from './sale';

const milk: RiderLoadItem = {
  productId: 'p1', name: 'Leche', imageUrl: null, assignedQuantity: 30, remainingQuantity: 30,
  presentations: [{ id: 'piece', name: 'Pieza', factor: 1, priceCents: 1000 }, { id: 'box', name: 'Caja', factor: 12, priceCents: 12000 }],
};

describe('rider sales', () => {
  it('applies the customer tier like the server', () => {
    const rules = [
      { presentationId: 'piece', minQuantity: 1, discountBps: 1000, priceCents: null },
      { presentationId: 'piece', minQuantity: 10, discountBps: null, priceCents: 700 },
    ];
    expect(unitPrice(1000, rules, 'piece', 2)).toBe(900);
    expect(unitPrice(1000, rules, 'piece', 10)).toBe(700);
    expect(unitPrice(1000, rules, 'box', 1)).toBe(1000);
    expect(unitPrice(1000, [], 'piece', 3)).toBe(1000);
  });
  it('caps quantities by what is left, across presentations of the same product', () => {
    expect(maxQuantity(milk, milk.presentations[1], {})).toBe(2);
    expect(maxQuantity(milk, milk.presentations[0], { box: 2 })).toBe(6);
    expect(maxQuantity(milk, milk.presentations[1], { piece: 7 })).toBe(1);
    expect(maxQuantity(milk, milk.presentations[0], {}, 40)).toBe(0);
  });
  it('takes queued sales off the load', () => {
    const queued = [{ saleId: 's', customerName: 'x', totalCents: 1, baseByProduct: { p1: 12 }, request: {} as never }];
    expect(withPending([milk], queued)[0].remainingQuantity).toBe(18);
  });
  it('prices the cart and builds an idempotent request', () => {
    const cart = { box: 1, piece: 3 };
    expect(priceCart([milk], cart, []).totalCents).toBe(15000);
    const sale = buildSale([milk], cart, [], { customerId: null, customerName: 'Público general', cashReceivedCents: 20000, now: new Date('2026-12-21T10:00:00Z'), saleId: 's-1' });
    expect(sale.request).toEqual({
      saleId: 's-1', customerId: null, cashReceivedCents: 20000, soldAt: '2026-12-21T10:00:00.000Z',
      lines: [{ presentationId: 'piece', quantity: 3 }, { presentationId: 'box', quantity: 1 }],
    });
    expect(sale.baseByProduct).toEqual({ p1: 15 });
    expect(sale.totalCents).toBe(15000);
  });
});
