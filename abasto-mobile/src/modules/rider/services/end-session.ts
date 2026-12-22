import { stopBackgroundTracking } from './location-task';
import { clearLocationBuffer } from './location-uploader';
import { useMarkQueue } from './mark-queue';
import { useSaleQueue } from './sale-queue';
import { useStartStore } from './start-store';

/** Stops sharing the location. Never fails: signing out must not depend on it. */
export async function stopRiderTracking() {
  try {
    await stopBackgroundTracking();
  } catch {
    // Nothing to do: the session ends anyway.
  }
}

/** Forgets everything of this rider: tracking, buffered fixes, queues and started routes. */
export async function endRiderSession() {
  await stopRiderTracking();
  try {
    clearLocationBuffer();
  } catch {
    // Same as above.
  }
  useMarkQueue.getState().reset();
  useSaleQueue.getState().reset();
  useStartStore.getState().reset();
}
