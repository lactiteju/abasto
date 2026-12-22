import type { Branch } from '@abasto/store-contracts';

/** Straight-line distance: one decimal when close, whole kilometers from 10 on. */
export function distanceLabel(km: number) {
  if (km < 0.1) return 'menos de 0.1 km';
  return `${km < 10 ? Math.round(km * 10) / 10 : Math.round(km)} km`;
}

/** The warehouse line of a branch card; null when there is nothing to say. */
export function nearestWarehouseLabel({ point, nearestWarehouse }: Pick<Branch, 'point' | 'nearestWarehouse'>) {
  if (!point) return 'Marca su punto en el mapa';
  if (!nearestWarehouse) return null;
  return `Almacén más cercano: ${nearestWarehouse.name} · ${distanceLabel(nearestWarehouse.distanceKm)}`;
}
