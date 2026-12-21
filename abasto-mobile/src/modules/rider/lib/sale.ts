import type { RiderCreateSaleRequest, RiderCustomerRule, RiderLoadItem, RiderLoadPresentation } from '@abasto/store-contracts';

/** Quantities in the cart by presentation id. */
export type Cart = Record<string, number>;

/** A sale made on the phone that the server has not confirmed yet. `saleId` makes retries idempotent. */
export type QueuedSale = {
  saleId: string;
  request: RiderCreateSaleRequest;
  /** For the list while it waits. */
  customerName: string;
  totalCents: number;
  /** Base units per product, to keep «Quedan» honest until it syncs. */
  baseByProduct: Record<string, number>;
};

export const makeSaleId = (now = Date.now(), random = Math.random()) => `s-${now.toString(36)}-${random.toString(36).slice(2, 10)}`;

/**
 * Same rule as the server (the server freezes the final price): the tier with
 * the highest `minQuantity` not above the quantity; a discount rounds once to
 * the nearest cent, a fixed price replaces the list price.
 */
export function unitPrice(listCents: number, rules: readonly RiderCustomerRule[], presentationId: string, quantity: number): number {
  const rule = rules.filter(r => r.presentationId === presentationId && r.minQuantity <= quantity).sort((a, b) => b.minQuantity - a.minQuantity)[0];
  if (rule?.priceCents != null) return rule.priceCents;
  if (rule?.discountBps != null) return Math.floor((listCents * (10000 - rule.discountBps) + 5000) / 10000);
  return listCents;
}

const baseOf = (item: RiderLoadItem, cart: Cart) => item.presentations.reduce((sum, p) => sum + (cart[p.id] ?? 0) * p.factor, 0);

/** Most of a presentation that can still be added: what is left on the truck minus the rest of the cart for the same product. */
export function maxQuantity(item: RiderLoadItem, presentation: RiderLoadPresentation, cart: Cart, pendingBase = 0): number {
  const others = baseOf(item, cart) - (cart[presentation.id] ?? 0) * presentation.factor;
  return Math.max(0, Math.floor((item.remainingQuantity - pendingBase - others) / presentation.factor));
}

/** Items with the units already promised in queued sales taken off. */
export function withPending(items: readonly RiderLoadItem[], queue: readonly QueuedSale[]): RiderLoadItem[] {
  return items.map(item => ({ ...item, remainingQuantity: Math.max(0, item.remainingQuantity - queue.reduce((sum, sale) => sum + (sale.baseByProduct[item.productId] ?? 0), 0)) }));
}

export type PricedLine = { presentationId: string; productName: string; presentationName: string; quantity: number; unitCents: number; lineCents: number };

export function priceCart(items: readonly RiderLoadItem[], cart: Cart, rules: readonly RiderCustomerRule[]): { lines: PricedLine[]; totalCents: number } {
  const lines: PricedLine[] = [];
  for (const item of items) {
    for (const p of item.presentations) {
      const quantity = cart[p.id] ?? 0;
      if (quantity <= 0) continue;
      const unitCents = unitPrice(p.priceCents, rules, p.id, quantity);
      lines.push({ presentationId: p.id, productName: item.name, presentationName: p.name, quantity, unitCents, lineCents: unitCents * quantity });
    }
  }
  return { lines, totalCents: lines.reduce((sum, line) => sum + line.lineCents, 0) };
}

export function baseByProduct(items: readonly RiderLoadItem[], cart: Cart): Record<string, number> {
  return Object.fromEntries(items.map(item => [item.productId, baseOf(item, cart)]).filter(([, base]) => (base as number) > 0));
}

export function buildSale(items: readonly RiderLoadItem[], cart: Cart, rules: readonly RiderCustomerRule[], input: { customerId: string | null; customerName: string; cashReceivedCents: number; now?: Date; saleId?: string }): QueuedSale {
  const saleId = input.saleId ?? makeSaleId();
  const { lines, totalCents } = priceCart(items, cart, rules);
  return {
    saleId, customerName: input.customerName, totalCents, baseByProduct: baseByProduct(items, cart),
    request: { saleId, customerId: input.customerId, lines: lines.map(({ presentationId, quantity }) => ({ presentationId, quantity })), cashReceivedCents: input.cashReceivedCents, soldAt: (input.now ?? new Date()).toISOString() },
  };
}
