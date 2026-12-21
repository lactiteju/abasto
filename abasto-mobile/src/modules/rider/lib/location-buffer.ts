import { riderLocationBatchMax, type RiderLocationBatch } from '@abasto/store-contracts';

export type Fix = RiderLocationBatch['locations'][number];

/** Fixes kept while offline; the oldest go first when the phone stays without signal for hours. */
export const MAX_BUFFERED = 1000;

export const appendFixes = (buffer: readonly Fix[], fixes: readonly Fix[]): Fix[] => [...buffer, ...fixes].slice(-MAX_BUFFERED);

/** The next batch to upload (oldest first) and what stays behind. */
export function nextBatch(buffer: readonly Fix[]): { batch: Fix[]; rest: Fix[] } {
  return { batch: buffer.slice(0, riderLocationBatchMax), rest: buffer.slice(riderLocationBatchMax) };
}

type ExpoFix = { coords: { latitude: number; longitude: number; accuracy: number | null }; timestamp: number };

export const toFix = ({ coords, timestamp }: ExpoFix): Fix => ({
  latitude: coords.latitude,
  longitude: coords.longitude,
  accuracy: coords.accuracy ?? null,
  recordedAt: new Date(timestamp).toISOString(),
});
