import type { MapPoint } from '@abasto/store-contracts';
import * as Location from 'expo-location';
import { useState } from 'react';

const denied = 'No tenemos permiso para ver tu ubicación. Actívalo en los ajustes o mueve el mapa hasta tu sucursal.';

/** Asks for the device location once per tap; `nonce` makes the map move even to the same spot. */
export function useCurrentLocation() {
  const [target, setTarget] = useState<{ point: MapPoint; nonce: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function locate() {
    if (locating) return;
    setProblem(null);
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) return setProblem(denied);
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setTarget(current => ({ point: { lat: coords.latitude, lng: coords.longitude }, nonce: (current?.nonce ?? 0) + 1 }));
    } catch {
      setProblem('No pudimos obtener tu ubicación. Intenta de nuevo o mueve el mapa.');
    } finally {
      setLocating(false);
    }
  }

  return { target, locating, problem, locate };
}
