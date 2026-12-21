import type { StoreOrder } from '@abasto/store-contracts';

export const unitCount = (order: StoreOrder) => order.lines.reduce((sum, line) => sum + line.quantity, 0);

export const unitsLabel = (order: StoreOrder) => {
  const units = unitCount(order);
  return `${units} ${units === 1 ? 'bulto' : 'bultos'}`;
};
