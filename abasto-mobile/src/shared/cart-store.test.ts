/// <reference types="jest" />
import { useCartStore } from './cart-store';

jest.mock('@/lib/storage', () => ({ mmkvStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } }));

const carts = () => useCartStore.getState().carts;
const stockUp = (warehouseId: string, lines: { presentationId: string; quantity: number }[]) =>
  useCartStore.getState().stockUp(warehouseId, lines);

beforeEach(() => useCartStore.getState().reset());

describe('stockUp (reorder)', () => {
  it('raises lines to at least the quantity, keeping bigger and unrelated ones', () => {
    useCartStore.setState({ warehouseId: 'w1', carts: { w1: [{ presentationId: 'a', quantity: 1 }, { presentationId: 'b', quantity: 9 }, { presentationId: 'c', quantity: 2 }] } });
    stockUp('w1', [{ presentationId: 'a', quantity: 3 }, { presentationId: 'b', quantity: 4 }, { presentationId: 'd', quantity: 2 }]);
    expect(carts().w1).toEqual([{ presentationId: 'a', quantity: 3 }, { presentationId: 'b', quantity: 9 }, { presentationId: 'c', quantity: 2 }, { presentationId: 'd', quantity: 2 }]);
  });
  it('never doubles when applied twice', () => {
    stockUp('w1', [{ presentationId: 'a', quantity: 3 }]);
    stockUp('w1', [{ presentationId: 'a', quantity: 3 }]);
    expect(carts().w1).toEqual([{ presentationId: 'a', quantity: 3 }]);
  });
  it('selects the other warehouse and leaves the previous cart alone', () => {
    useCartStore.setState({ warehouseId: 'w1', carts: { w1: [{ presentationId: 'a', quantity: 1 }] } });
    stockUp('w2', [{ presentationId: 'b', quantity: 2 }]);
    expect(useCartStore.getState().warehouseId).toBe('w2');
    expect(carts()).toEqual({ w1: [{ presentationId: 'a', quantity: 1 }], w2: [{ presentationId: 'b', quantity: 2 }] });
  });
  it('clamps to 999', () => {
    stockUp('w1', [{ presentationId: 'a', quantity: 5000 }]);
    expect(carts().w1).toEqual([{ presentationId: 'a', quantity: 999 }]);
  });
});
