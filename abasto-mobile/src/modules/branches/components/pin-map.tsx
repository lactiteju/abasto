import { Camera, Map, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useRef } from 'react';
import { mapStyle } from '@/lib/map-style';
import type { PinMapProps } from './pin-map.types';

/** Native map (MapLibre React Native). The web build uses `pin-map.web.tsx` with maplibre-gl. */
export default function PinMap({ initialView, target, onMoveStart, onCenterChange }: PinMapProps) {
  const camera = useRef<CameraRef>(null);

  useEffect(() => {
    if (target) camera.current?.easeTo({ center: [target.point.lng, target.point.lat], zoom: 16, duration: 500 });
  }, [target]);

  // The native view keeps the parent ScrollView from stealing drags; a texture view scrolls cleanly inside it.
  return (
    <Map
      style={{ flex: 1 }}
      mapStyle={mapStyle as never}
      androidView="texture"
      compass={false}
      logo={false}
      touchRotate={false}
      touchPitch={false}
      attributionPosition={{ bottom: 8, right: 8 }}
      onRegionWillChange={onMoveStart}
      onRegionDidChange={event => {
        const [lng, lat] = event.nativeEvent.center;
        onCenterChange({ lat, lng });
      }}>
      <Camera ref={camera} initialViewState={initialView} />
    </Map>
  );
}
