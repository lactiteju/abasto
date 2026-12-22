import { ApiRequestError } from '@/lib/api/client';
import { mmkv } from '@/lib/storage';
import { appendFixes, nextBatch, type Fix } from '../lib/location-buffer';
import { sendLocations } from './rider-api';

const bufferKey = 'rider-location-buffer';

function readBuffer(): Fix[] {
  try {
    const parsed: unknown = JSON.parse(mmkv.getString(bufferKey) ?? '[]');
    return Array.isArray(parsed) ? (parsed as Fix[]) : [];
  } catch {
    return [];
  }
}

const writeBuffer = (fixes: Fix[]) => {
  if (fixes.length) mmkv.set(bufferKey, JSON.stringify(fixes));
  else mmkv.remove(bufferKey);
};

export const clearLocationBuffer = () => mmkv.remove(bufferKey);

/** What the upload found out: `over` when the server says there is no outing to share. */
export type UploadResult = 'ok' | 'over';

let uploading: Promise<UploadResult> | null = null;

/**
 * Stores the new fixes and uploads the buffer in batches. Safe to call from the
 * background task: with no signal the fixes simply stay for the next call. The
 * server answers 409 when the outing is over; the buffer is dropped then.
 */
export function recordFixes(fixes: readonly Fix[]): Promise<UploadResult> {
  writeBuffer(appendFixes(readBuffer(), fixes));
  uploading ??= (async () => {
    try {
      for (;;) {
        const buffer = readBuffer();
        if (!buffer.length) return 'ok';
        const { batch } = nextBatch(buffer);
        try {
          await sendLocations({ locations: batch });
        } catch (failure) {
          if (!(failure instanceof ApiRequestError && failure.code === 'conflict')) return 'ok';
          clearLocationBuffer();
          return 'over';
        }
        // Fixes that arrived while this batch was in flight come after it and stay.
        writeBuffer(readBuffer().slice(batch.length));
      }
    } finally {
      uploading = null;
    }
  })();
  return uploading;
}
