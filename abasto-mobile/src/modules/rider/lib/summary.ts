import type { OutingItem } from './outing';

/** Results of a finished outing. Failed deliveries are also the orders that go back to the warehouse. */
export function endSummary(items: readonly OutingItem[]) {
  const delivered = items.filter(item => item.status === 'Entregado');
  return {
    delivered: delivered.length,
    failed: items.filter(item => item.status === 'No entregado').length,
    visited: items.filter(item => item.status === 'Visitado').length,
    cashCents: delivered.reduce((sum, item) => sum + (item.cashReportedCents ?? 0), 0),
  };
}
