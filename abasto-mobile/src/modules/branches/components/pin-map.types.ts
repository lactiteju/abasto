import type { MapPoint } from '@abasto/store-contracts';
import type { MapViewState } from '../lib/initial-view';

export type PinMapProps = {
  initialView: MapViewState;
  /** Moves the map there each time `nonce` changes. */
  target: { point: MapPoint; nonce: number } | null;
  onMoveStart: () => void;
  /** The point under the fixed pin after the map moves. */
  onCenterChange: (point: MapPoint) => void;
};
