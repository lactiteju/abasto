import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { toFix } from '../lib/location-buffer';
import { recordFixes } from './location-uploader';

export const LOCATION_TASK = 'abasto-rider-location';

// Must be defined at module scope (imported by the root layout) so the OS can wake the task headless.
TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  await recordFixes(data.locations.map(toFix));
});

/** Starts background updates (~30 s / ~100 m) with the Android foreground-service notification. */
export async function startBackgroundTracking(): Promise<boolean> {
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (!foreground.granted) return false;
  const background = await Location.requestBackgroundPermissionsAsync();
  if (!background.granted) return false;
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) return true;
  await Location.startLocationUpdatesAsync(LOCATION_TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: 30_000,
    distanceInterval: 100,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Ruta de entregas activa',
      notificationBody: 'Abarroteros comparte tu ubicación con el almacén mientras dure la ruta.',
      notificationColor: '#a8173f',
    },
  });
  return true;
}

export async function stopBackgroundTracking() {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
}
