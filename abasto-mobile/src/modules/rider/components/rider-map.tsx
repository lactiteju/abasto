import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusCamera } from '../hooks/use-focus-camera';
import { boundsOf, LEG_MAX_ZOOM, legBounds, type RiderMapProps } from '../lib/map-data';
import { mapStyle } from '@/lib/map-style';

/** Native map (MapLibre React Native). The web build uses `rider-map.web.tsx` with maplibre-gl. */
export default function RiderMap({ view, position, fitNonce, focusKey, onPinPress, padding }: RiderMapProps) {
  const camera = useRef<CameraRef>(null);

  useEffect(() => {
    const bounds = boundsOf([...view.framing, ...(position ? [[position.longitude, position.latitude] as [number, number]] : [])]);
    if (!bounds || !padding) return;
    camera.current?.fitBounds(bounds, { padding, duration: 600 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-frame only on request or when the outing first arrives
  }, [fitNonce, view.pins.length, padding === null]);

  useFocusCamera(focusKey, padding, free => {
    const leg = legBounds(view, focusKey, position);
    if (leg) camera.current?.fitBounds(leg, { padding: free, duration: 500 });
  });

  return <Map style={{ flex: 1 }} mapStyle={mapStyle as never} compass={false} logo={false} attributionPosition={{ top: padding?.top ?? 116, right: 8 }}>
    <Camera ref={camera} maxZoom={LEG_MAX_ZOOM + 2} initialViewState={{ center: view.warehouse ?? [-103.35, 19.25], zoom: 12 }} />
    <GeoJSONSource id="paths" data={view.paths as never}>
      <Layer id="paths-casing" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.9 }} />
      <Layer id="paths-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': ['get', 'color'], 'line-width': 5 }} />
    </GeoJSONSource>
    {view.warehouse && <Marker id="warehouse" lngLat={view.warehouse}>
      <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: '#2a1d33', borderWidth: 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>A</Text>
      </View>
    </Marker>}
    {view.pins.map(pin => <Marker key={pin.key} id={pin.key} lngLat={pin.coordinate}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Parada ${pin.label}`} onPress={() => onPinPress(pin.key)}
        style={{ minWidth: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ minWidth: pin.selected ? 40 : 32, height: pin.selected ? 40 : 32, borderRadius: 20, backgroundColor: pin.color, borderWidth: pin.selected ? 4 : 3, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: pin.selected ? 17 : 14, fontWeight: '800' }}>{pin.label}</Text>
        </View>
      </Pressable>
    </Marker>)}
    {position && <Marker id="me" lngLat={[position.longitude, position.latitude]}>
      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#1a73e8', borderWidth: 4, borderColor: '#fff' }} />
    </Marker>}
  </Map>;
}
