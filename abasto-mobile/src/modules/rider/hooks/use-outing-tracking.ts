import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { OwnPosition } from '../lib/map-data';
import type { StartState } from '../lib/start';
import { toFix } from '../lib/location-buffer';
import { recordFixes } from '../services/location-uploader';
import { startBackgroundTracking, stopBackgroundTracking } from '../services/location-task';

export type TrackingState = { position: OwnPosition | null; permission: 'unknown' | 'granted' | 'denied' };

/**
 * Own position for the map plus location sharing, only while the outing is
 * active and started on this phone (`off` stops sharing; `ask` and an unknown
 * state ask for nothing and leave a running task alone). Native: foreground watch for the dot and a background task (with the
 * Android foreground-service notification) for the upload. Web: no background
 * tracking, the foreground watch uploads too. Another `outingId` starts again: the
 * task stops by itself when the server closes the previous one.
 */
export function useOutingTracking(outing: StartState | null, outingId: string): TrackingState {
  const [state, setState] = useState<TrackingState>({ position: null, permission: 'unknown' });
  const [attempt, setAttempt] = useState(0);
  const denied = state.permission === 'denied';

  // Back from the settings with the permission granted: start again. Only reads the permission, never prompts.
  useEffect(() => {
    if (!denied) return;
    const subscription = AppState.addEventListener('change', next => {
      if (next !== 'active') return;
      void Location.getForegroundPermissionsAsync().then(result => { if (result.granted) setAttempt(value => value + 1); }).catch(() => {});
    });
    return () => subscription.remove();
  }, [denied]);

  useEffect(() => {
    if (outing === 'off') void stopBackgroundTracking().catch(() => {});
    if (outing !== 'started') return;
    let cancelled = false;
    let subscription: Location.LocationSubscription | null = null;
    void (async () => {
      const foreground = await Location.requestForegroundPermissionsAsync().catch(() => null);
      if (cancelled) return;
      if (!foreground?.granted) return setState(prev => ({ ...prev, permission: 'denied' }));
      setState(prev => ({ ...prev, permission: 'granted' }));
      const background = await startBackgroundTracking().catch(() => false);
      if (cancelled) return;
      subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 30_000, distanceInterval: 50 },
        location => {
          const { latitude, longitude, accuracy } = location.coords;
          setState({ permission: 'granted', position: { latitude, longitude, accuracy } });
          // Without the background task (web, or "always" denied) the foreground watch is what uploads.
          if (!background || Platform.OS === 'web') void recordFixes([toFix(location)]);
        },
      ).catch(() => null);
      if (cancelled) subscription?.remove();
    })();
    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [outing, outingId, attempt]);

  return state;
}
