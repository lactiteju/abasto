import type { OrderStatus, StoreOrder } from '@abasto/store-contracts';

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

const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' });
const deliveryDayFormat = new Intl.DateTimeFormat('es-MX', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });

/** "miércoles 23 de diciembre" from a YYYY-MM-DD delivery day. */
export const formatDeliveryDay = (date: string) => deliveryDayFormat.format(new Date(`${date}T00:00:00Z`));

/** Delivery day phrase: "mañana (martes 22 de diciembre)" when tomorrow in Mexico City, else "el miércoles 23 de diciembre". */
export function deliveryDayPhrase(date: string, now: Date = new Date()): string {
  const [year, month, day] = dayKey.format(now).split('-').map(Number);
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
  return date === tomorrow ? `mañana (${formatDeliveryDay(date)})` : `el ${formatDeliveryDay(date)}`;
}

/** "20:00" → "8:00 p.m." */
export function formatCutoff(cutoff: string): string {
  const [hours, minutes] = cutoff.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'a.m.' : 'p.m.'}`;
}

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

/** Delivery orders stay Reservado until delivered; their label follows the delivery status. */
export function orderStatusStyle(order: Pick<StoreOrder, 'status' | 'fulfillment' | 'delivery'>) {
  if (order.fulfillment === 'delivery' && order.delivery) {
    if (order.status === 'Reservado') return { label: `● ${order.delivery.status}`, className: order.delivery.status === 'En camino' ? 'bg-primary-container/20 text-primary' : statusStyle.Reservado.className };
    if (order.status === 'Recogido') return { label: '● Entregado', className: statusStyle.Recogido.className };
  }
  return statusStyle[order.status];
}

const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit' });

/** An incident can be reported only the same day (Mexico City) the order was picked up; the server enforces it. */
export const canReportIncident = (order: { status: OrderStatus; pickedUpAt: string | null }, now = new Date()) =>
  order.status === 'Recogido' && order.pickedUpAt !== null && dayFormat.format(new Date(order.pickedUpAt)) === dayFormat.format(now);

const incidentFormat = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: 'numeric', minute: '2-digit' });
/** "2:30 p.m." (Mexico City time) from an ISO string. */
export const formatClock = (iso: string) => incidentFormat.format(new Date(iso));

/** Confirmation headline copy: a delivery order is brought to the customer, a pickup order is collected. */
export const confirmationLead = (delivery: boolean) =>
  delivery
    ? 'Tu pedido quedó apartado. Te lo llevamos y pagas en efectivo al recibirlo.'
    : 'Tu pedido quedó apartado. Recógelo en el almacén y págalo en efectivo.';

/** Badge under the folio: where the stock is held. */
export const confirmationBadge = (delivery: boolean, warehouseName: string) =>
  `${delivery ? 'Reparto desde' : 'Apartado en'} ${warehouseName}`;

/** Detail of the "Entregado" tracking step, in the tense that matches its state. */
export const deliveredStepDetail = (delivered: boolean) =>
  delivered ? 'Pedido entregado; pagado en efectivo al repartidor.' : 'Pagas en efectivo al repartidor al recibir.';
