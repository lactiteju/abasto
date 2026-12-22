import { deliveryRequestSchema, type Branch, type DeliveryQuote, type MapPoint } from '@abasto/store-contracts';

/** The choice "Otra dirección"; any other choice is a branch id, null means not chosen yet. */
export const otherDestination = 'other';

export type Destination = { kind: 'branch'; branch: Branch } | { kind: 'other' } | { kind: 'none' };

/** Where the order goes: the choice, else the only branch; with several nothing is assumed. */
export function resolveDestination(choice: string | null, branches: Branch[] | undefined): Destination {
  if (choice === otherDestination || !branches?.length) return { kind: 'other' };
  const branch = branches.find(item => item.id === choice) ?? (branches.length === 1 ? branches[0] : undefined);
  return branch ? { kind: 'branch', branch } : { kind: 'none' };
}

/** The point to quote and deliver to: the branch pin, or the device location for a typed address. */
export function destinationPoint(destination: Destination, devicePoint: MapPoint | null) {
  if (destination.kind === 'branch') return destination.branch.point;
  return destination.kind === 'other' ? devicePoint : null;
}

type DeliveryFields = { address: string; references: string; phone: string };

/** The `delivery` block of `POST orders`, or null while something is missing or invalid. */
export function deliveryBody(destination: Destination, { address, references, phone }: DeliveryFields, devicePoint: MapPoint | null, quote: DeliveryQuote | null, cashTenderedCents?: number) {
  const point = destinationPoint(destination, devicePoint);
  if (!point || !quote?.inRange) return null;
  const parsed = deliveryRequestSchema.safeParse({
    address: destination.kind === 'branch' ? destination.branch.address : address,
    references, phone, lat: point.lat, lng: point.lng, cashTenderedCents,
  });
  return parsed.success ? parsed.data : null;
}

/** Identifies one quote request; a new warehouse, point or attempt makes a new one. */
export function quoteRequestId(warehouseId: string | undefined, point: MapPoint | null, attempt: number) {
  return warehouseId && point ? `${warehouseId}|${point.lat}|${point.lng}|${attempt}` : null;
}

/** The answer only when it belongs to the current request, so a stale quote is never used. */
export function currentAnswer<T extends { requestId: string }>(answer: T | null, requestId: string | null) {
  return answer && answer.requestId === requestId ? answer : null;
}

/** The registered phone until the customer types; typed text always wins. */
export const phoneValue = (typed: string | null, registered: string | undefined) => typed ?? registered ?? '';

export function deliveryHint(destination: Destination) {
  if (destination.kind === 'none') return 'Elige a dónde llevamos tu pedido.';
  if (destination.kind === 'other') return 'Escribe tu dirección y teléfono y usa tu ubicación para calcular el envío.';
  return destination.branch.point ? 'Revisa tu teléfono y el envío a tu sucursal.' : 'Marca tu sucursal en el mapa para calcular el envío.';
}
