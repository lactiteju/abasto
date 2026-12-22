import type { MapPadding } from './map-padding';
import type { ItemStatus, Outing } from './outing';

export type Coordinate = [longitude: number, latitude: number];

export type MapPin = { key: string; label: string; color: string; status: ItemStatus; coordinate: Coordinate; selected: boolean };

export type PathCollection = {
  type: 'FeatureCollection';
  features: { type: 'Feature'; properties: { color: string }; geometry: { type: 'LineString'; coordinates: Coordinate[] } }[];
};

export type MapView = {
  paths: PathCollection;
  pins: MapPin[];
  warehouse: Coordinate | null;
  /** Everything worth framing on the first view. */
  framing: Coordinate[];
};

/** Daylight-readable pin colors by state. */
export const statusColor: Record<ItemStatus, string> = {
  Pendiente: '#a8173f',
  Entregado: '#2f6b5a',
  Visitado: '#2f6b5a',
  'No entregado': '#6f6366',
};

export function buildMapView(outing: Outing, selectedKey: string | null): MapView {
  const features = outing.paths.map(path => ({
    type: 'Feature' as const,
    properties: { color: path.color },
    geometry: { type: 'LineString' as const, coordinates: path.coordinates.map((pair): Coordinate => [pair[0] ?? 0, pair[1] ?? 0]) },
  }));
  const pins = outing.items.map((item): MapPin => ({
    key: item.key, label: String(item.number), color: statusColor[item.status], status: item.status,
    coordinate: [item.longitude, item.latitude], selected: item.key === selectedKey,
  }));
  // Later pins draw on top: the selected one must not hide under another at the same place.
  pins.sort((a, b) => Number(a.selected) - Number(b.selected));
  const warehouse: Coordinate | null = outing.warehouse ? [outing.warehouse.longitude, outing.warehouse.latitude] : null;
  const framing = [...pins.map(pin => pin.coordinate), ...(warehouse ? [warehouse] : []), ...features.flatMap(feature => feature.geometry.coordinates)];
  return { paths: { type: 'FeatureCollection', features }, pins, warehouse, framing };
}

/** [west, south, east, north] of the points; null when there are none. */
export function boundsOf(points: readonly Coordinate[]): [number, number, number, number] | null {
  if (!points.length) return null;
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const [lng, lat] of points) {
    west = Math.min(west, lng); east = Math.max(east, lng);
    south = Math.min(south, lat); north = Math.max(north, lat);
  }
  return [west, south, east, north];
}

/** Closest zoom when framing a leg: two points a few meters apart still show the streets around. */
export const LEG_MAX_ZOOM = 16;

/** Frames the way to a pin: from the rider, or the warehouse while the position is unknown. Null when the pin is gone. */
export function legBounds(view: MapView, pinKey: string | null, position: OwnPosition | null) {
  const pin = view.pins.find(candidate => candidate.key === pinKey);
  if (!pin) return null;
  const origin: Coordinate | null = position ? [position.longitude, position.latitude] : view.warehouse;
  return boundsOf(origin ? [origin, pin.coordinate] : [pin.coordinate]);
}

export type OwnPosition = { latitude: number; longitude: number; accuracy: number | null };

export type RiderMapProps = {
  view: MapView;
  position: OwnPosition | null;
  /** Re-frames the whole outing every time it changes. */
  fitNonce: number;
  /** Centers on this pin when it changes. */
  focusKey: string | null;
  onPinPress: (pinKey: string) => void;
  /** Room taken by the header and the sheet; null until both are measured. */
  padding: MapPadding | null;
};
