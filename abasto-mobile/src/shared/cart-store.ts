import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { mmkvStorage } from '@/lib/storage';

/** Same shape as the web store cart (`abasto-web/.../store/lib/cart.ts`): one list of lines per warehouse. */
export type CartLine = { presentationId: string; quantity: number };

const MAX_LINE_QUANTITY = 999;
const clamp = (quantity: number) => Math.min(Math.max(Math.trunc(quantity), 0), MAX_LINE_QUANTITY);
const NO_LINES: CartLine[] = [];

type CartState = {
  /** Warehouse the customer picks up from; null until chosen. */
  warehouseId: string | null;
  carts: Record<string, CartLine[]>;
  selectWarehouse: (warehouseId: string) => void;
  add: (presentationId: string, quantity?: number) => void;
  setQuantity: (presentationId: string, quantity: number) => void;
  /** Selects the warehouse and raises each line to at least the given quantity (never adds on top). */
  stockUp: (warehouseId: string, wanted: CartLine[]) => void;
  /** Swaps a line to another presentation of the same product, keeping its quantity. */
  switchPresentation: (fromId: string, toId: string) => void;
  remove: (presentationId: string) => void;
  clearWarehouse: (warehouseId: string) => void;
  reset: () => void;
};

function withLines(state: CartState, lines: CartLine[]): Pick<CartState, 'carts'> {
  const warehouseId = state.warehouseId;
  if (!warehouseId) return { carts: state.carts };
  const { [warehouseId]: _old, ...rest } = state.carts;
  return { carts: lines.length ? { ...rest, [warehouseId]: lines } : rest };
}

export const useCartStore = create<CartState>()(persist((set) => ({
  warehouseId: null,
  carts: {},
  selectWarehouse: warehouseId => set({ warehouseId }),
  add: (presentationId, quantity = 1) => set(state => {
    const lines = state.warehouseId ? state.carts[state.warehouseId] ?? NO_LINES : NO_LINES;
    const found = lines.some(line => line.presentationId === presentationId);
    return withLines(state, found
      ? lines.map(line => line.presentationId === presentationId ? { ...line, quantity: clamp(line.quantity + quantity) } : line)
      : [...lines, { presentationId, quantity: clamp(quantity) }]);
  }),
  setQuantity: (presentationId, quantity) => set(state => {
    const lines = state.warehouseId ? state.carts[state.warehouseId] ?? NO_LINES : NO_LINES;
    const next = clamp(quantity);
    return withLines(state, next < 1
      ? lines.filter(line => line.presentationId !== presentationId)
      : lines.map(line => line.presentationId === presentationId ? { ...line, quantity: next } : line));
  }),
  stockUp: (warehouseId, wanted) => set(state => {
    const lines = [...(state.carts[warehouseId] ?? NO_LINES)];
    for (const { presentationId, quantity } of wanted) {
      const at = lines.findIndex(line => line.presentationId === presentationId);
      if (at < 0) lines.push({ presentationId, quantity: clamp(quantity) });
      else lines[at] = { presentationId, quantity: Math.max(lines[at].quantity, clamp(quantity)) };
    }
    return { warehouseId, ...withLines({ ...state, warehouseId }, lines) };
  }),
  switchPresentation: (fromId, toId) => set(state => {
    const lines = state.warehouseId ? state.carts[state.warehouseId] ?? NO_LINES : NO_LINES;
    const from = lines.find(line => line.presentationId === fromId);
    if (!from || fromId === toId) return state;
    const without = lines.filter(line => line.presentationId !== fromId);
    const target = without.find(line => line.presentationId === toId);
    return withLines(state, target
      ? without.map(line => line.presentationId === toId ? { ...line, quantity: clamp(line.quantity + from.quantity) } : line)
      : lines.map(line => line.presentationId === fromId ? { ...line, presentationId: toId } : line));
  }),
  remove: presentationId => set(state => {
    const lines = state.warehouseId ? state.carts[state.warehouseId] ?? NO_LINES : NO_LINES;
    return withLines(state, lines.filter(line => line.presentationId !== presentationId));
  }),
  clearWarehouse: warehouseId => set(state => {
    const { [warehouseId]: _old, ...rest } = state.carts;
    return { carts: rest };
  }),
  reset: () => set({ warehouseId: null, carts: {} }),
}), { name: 'abasto-cart', storage: createJSONStorage(() => mmkvStorage) }));

/** Lines of the selected warehouse's cart (a stable empty array when there are none). */
export const useCartLines = () => useCartStore(state => (state.warehouseId ? state.carts[state.warehouseId] : undefined) ?? NO_LINES);

/** Units in the selected warehouse's cart, for header and tab badges. */
export const useCartCount = () => useCartStore(state => (state.warehouseId ? state.carts[state.warehouseId] ?? NO_LINES : NO_LINES).reduce((sum, line) => sum + line.quantity, 0));
