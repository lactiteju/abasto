import type { StoreOrder } from '@abasto/store-contracts';
import { deliveredStepDetail, formatClock, formatDeliveryDay } from '@/shared/order-labels';

/** What the status color means: on track, on the way, closed or expired. */
export type OrderTone = 'onTrack' | 'onTheWay' | 'closed' | 'error';
export type OrderStatusIcon = 'calendar' | 'truck' | 'store' | 'check' | 'cancel' | 'expired';
export type OrderHeadline = { title: string; detail: string; tone: OrderTone; icon: OrderStatusIcon };
export type OrderStep = { title: string; detail: string; at: string | null; state: 'done' | 'current' | 'next' };

const zone = 'America/Mexico_City';
const dayKeyFormat = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
const shortDayFormat = new Intl.DateTimeFormat('es-MX', { timeZone: zone, day: 'numeric', month: 'short' });

/** YYYY-MM-DD of an instant in Mexico City. */
const dayKey = (date: Date) => dayKeyFormat.format(date);
const longDay = (day: string) => formatDeliveryDay(day).replace(',', '');
const nextDay = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
const clock = (iso: string) => formatClock(iso).replace(/\s+/g, ' ');

/** "20 dic, 11:41 a.m.": when a timeline step happened. */
export const formatStepTime = (iso: string) => `${shortDayFormat.format(new Date(iso))}, ${clock(iso)}`;

function closedOn(iso: string | null, now: Date) {
  if (!iso) return '';
  const day = dayKey(new Date(iso));
  return day === dayKey(now) ? 'Hoy' : `El ${longDay(day)}`;
}

function deliveryHeadline(delivery: NonNullable<StoreOrder['delivery']>, now: Date): OrderHeadline {
  const rider = delivery.riderName ? `Lo lleva ${delivery.riderName}` : null;
  if (delivery.status === 'En camino') {
    return { title: 'Va en camino', detail: rider ?? 'Va hacia tu domicilio', tone: 'onTheWay', icon: 'truck' };
  }
  const today = dayKey(now);
  const day = delivery.deliveryDate;
  if (day < today) {
    return { title: 'Entrega pendiente', detail: `Era para el ${longDay(day)}`, tone: 'onTrack', icon: 'calendar' };
  }
  const when = day === today ? 'hoy' : day === nextDay(today) ? 'mañana' : `el ${longDay(day)}`;
  return { title: `Llega ${when}`, detail: rider ?? 'Aún sin repartidor asignado', tone: 'onTrack', icon: 'calendar' };
}

function pickupHeadline(order: StoreOrder, now: Date): OrderHeadline {
  const day = dayKey(new Date(order.expiresAt));
  const time = clock(order.expiresAt);
  const article = time.startsWith('1:') ? 'la' : 'las';
  return {
    title: day === dayKey(now) ? 'Recoge hoy' : `Recoge hasta el ${longDay(day)}`,
    detail: `Antes de ${article} ${time} en almacén ${order.warehouseName}`,
    tone: 'onTrack',
    icon: 'store',
  };
}

/** The one thing the customer needs to know about an order, in Mexico City dates. */
export function orderHeadline(order: StoreOrder, now: Date = new Date()): OrderHeadline {
  if (order.status === 'Cancelado') {
    return { title: 'Cancelado', detail: 'No se cobró nada', tone: 'closed', icon: 'cancel' };
  }
  if (order.status === 'Vencido') {
    return { title: 'Venció sin recogerse', detail: closedOn(order.expiresAt, now), tone: 'error', icon: 'expired' };
  }
  if (order.status === 'Recogido') {
    const at = order.delivery ? order.delivery.deliveredAt : order.pickedUpAt;
    return { title: order.delivery ? 'Entregado' : 'Recogido', detail: closedOn(at, now), tone: 'closed', icon: 'check' };
  }
  return order.delivery ? deliveryHeadline(order.delivery, now) : pickupHeadline(order, now);
}

/** Timeline of a delivery from its real timestamps; empty for pickups and orders closed without delivery. */
export function orderSteps(order: StoreOrder): OrderStep[] {
  const { delivery, status } = order;
  if (!delivery || status === 'Cancelado' || status === 'Vencido') return [];
  const steps = [
    { title: 'Pedido recibido', at: order.createdAt, detail: 'Guardamos tus productos' },
    { title: 'Repartidor asignado', at: delivery.assignedAt, detail: delivery.riderName ?? 'El almacén elegirá quién lo lleva' },
    { title: 'En camino', at: delivery.onTheWayAt, detail: 'Sale del almacén a tu domicilio' },
    { title: 'Entregado', at: delivery.deliveredAt, detail: deliveredStepDetail(delivery.deliveredAt !== null) },
  ];
  const delivered = status === 'Recogido' || delivery.status === 'Entregado';
  // A later timestamp implies the earlier steps happened, even if theirs is missing.
  const reached = delivered ? steps.length - 1 : steps.findLastIndex(step => step.at !== null);
  return steps.map((step, index) => ({
    ...step,
    state: index <= reached ? 'done' : index === reached + 1 ? 'current' : 'next',
  }));
}
