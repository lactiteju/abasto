import type { OrderStatus } from '@abasto/store-contracts';

/** "PED-3F2A9C1E": the first 8 characters of the order id (same code as the web store). */
export const orderCode = (id: string) => `PED-${id.slice(0, 8).toUpperCase()}`;

const pickupFormat = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City',
  weekday: 'long',
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
});

/** "lunes, 9 nov, 2:30 p.m." (Mexico City time) from an ISO string. */
export const formatPickupDate = (iso: string) => pickupFormat.format(new Date(iso));

/** Deadline line for an order: open while Reservado, past tense once Vencido, none otherwise. */
export function pickupDeadline(status: OrderStatus, expiresAt: string): { prefix: string; date: string } | null {
  if (status === 'Reservado') return { prefix: 'Recoge antes de', date: formatPickupDate(expiresAt) };
  if (status === 'Vencido') return { prefix: 'Venció el', date: formatPickupDate(expiresAt) };
  return null;
}

export const statusStyle: Record<OrderStatus, { label: string; className: string }> = {
  Reservado: { label: '● Reservado', className: 'bg-stock-green-bg text-stock-green' },
  Recogido: { label: '● Recogido', className: 'bg-surface-container-high text-text-carbon' },
  Cancelado: { label: '● Cancelado', className: 'bg-surface-container-high text-text-muted' },
  Vencido: { label: '● Vencido', className: 'bg-surface-container-high text-error' },
};
