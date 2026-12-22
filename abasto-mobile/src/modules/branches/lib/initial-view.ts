import type { MapPoint } from '@abasto/store-contracts';

export type MapViewState = { center: [longitude: number, latitude: number]; zoom: number };

const mexico: MapViewState = { center: [-102.55, 23.63], zoom: 4 };

/** Where the picker opens: the saved pin, else the selected warehouse, else all of Mexico. */
export function initialView(saved: MapPoint | null, warehouse: MapPoint | null | undefined): MapViewState {
  if (saved) return { center: [saved.lng, saved.lat], zoom: 16 };
  if (warehouse) return { center: [warehouse.lng, warehouse.lat], zoom: 13 };
  return mexico;
}
