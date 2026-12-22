import { useEffect, useRef } from 'react';
import type { MapPadding } from '../lib/map-padding';

/** The sheet takes its new height right after the focus changes: the camera follows it only this long. */
const SETTLE_MS = 1_000;

/**
 * Runs `move` when another pin takes the focus, and again if the overlays change
 * height because of it. Later height changes (a notice, a longer card) leave the
 * camera where the rider put it.
 */
export function useFocusCamera(focusKey: string | null, padding: MapPadding | null, move: (padding: MapPadding) => void) {
  const last = useRef<{ pin: string | null; at: number }>({ pin: null, at: 0 });
  useEffect(() => {
    if (!padding) return;
    if (last.current.pin !== focusKey) last.current = { pin: focusKey, at: Date.now() };
    else if (Date.now() - last.current.at > SETTLE_MS) return;
    if (focusKey) move(padding);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `move` reads the latest pins; only focus and heights trigger it
  }, [focusKey, padding?.top, padding?.bottom]);
}
