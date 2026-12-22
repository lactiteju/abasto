import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { useFocusCamera } from '../hooks/use-focus-camera';
import { boundsOf, type MapPin, type RiderMapProps } from '../lib/map-data';
import { mapStyle } from '@/lib/map-style';

// Metro cannot bundle the worker: it is copied to /public by scripts/copy-maplibre-worker.js.
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

const PATHS = 'paths';

function pinElement(pin: MapPin, onPress: (pinKey: string) => void) {
  const size = pin.selected ? 40 : 32;
  // The button is the 44px touch area; the circle inside keeps the pin's look.
  const element = document.createElement('button');
  element.type = 'button';
  element.setAttribute('aria-label', `Parada ${pin.label}`);
  Object.assign(element.style, { width: '44px', height: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'transparent', border: '0', padding: '0', cursor: 'pointer' });
  const circle = document.createElement('span');
  circle.textContent = pin.label;
  Object.assign(circle.style, {
    width: `${size}px`, height: `${size}px`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center',
    borderRadius: '50%', background: pin.color, color: '#fff', border: `${pin.selected ? 4 : 3}px solid #fff`,
    font: `800 ${pin.selected ? 17 : 14}px Inter, sans-serif`, boxShadow: '0 1px 4px rgba(0,0,0,.4)',
  });
  element.appendChild(circle);
  element.addEventListener('click', event => { event.stopPropagation(); onPress(pin.key); });
  return element;
}

function dotElement(kind: 'warehouse' | 'me') {
  const element = document.createElement('div');
  if (kind === 'warehouse') {
    element.textContent = 'A';
    Object.assign(element.style, { width: '30px', height: '30px', borderRadius: '8px', background: '#2a1d33', color: '#fff', border: '3px solid #fff', font: '800 14px Inter, sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center' });
  } else {
    Object.assign(element.style, { width: '22px', height: '22px', borderRadius: '50%', background: '#1a73e8', border: '4px solid #fff', boxShadow: '0 0 0 2px rgba(26,115,232,.35)' });
  }
  return element;
}

/** Web map (maplibre-gl) with the same data and style as the native one. Lets the Expo web build be QA'd. */
export default function RiderMap({ view, position, fitNonce, focusKey, onPinPress, padding }: RiderMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<maplibregl.Marker[]>([]);
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const [loaded, setLoaded] = useState(false);
  const pressRef = useRef(onPinPress);
  useEffect(() => { pressRef.current = onPinPress; });

  useEffect(() => {
    if (!container.current) return;
    const instance = new maplibregl.Map({
      container: container.current,
      style: mapStyle as maplibregl.StyleSpecification | string,
      center: view.warehouse ?? [-103.35, 19.25],
      zoom: 12,
      attributionControl: false,
    });
    instance.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
    map.current = instance;
    instance.on('load', () => setLoaded(true));
    return () => { instance.remove(); map.current = null; setLoaded(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the map is created once
  }, []);

  useEffect(() => {
    const instance = map.current;
    if (!instance || !loaded) return;
    const source = instance.getSource(PATHS) as maplibregl.GeoJSONSource | undefined;
    if (source) return void source.setData(view.paths as never);
    instance.addSource(PATHS, { type: 'geojson', data: view.paths as never });
    instance.addLayer({ id: 'paths-casing', type: 'line', source: PATHS, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 9, 'line-opacity': 0.9 } });
    instance.addLayer({ id: 'paths-line', type: 'line', source: PATHS, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 5 } });
  }, [view.paths, loaded]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    for (const marker of markers.current) marker.remove();
    const pinMarkers = view.pins.map(pin => new maplibregl.Marker({ element: pinElement(pin, key => pressRef.current(key)) }).setLngLat(pin.coordinate).addTo(instance));
    const warehouse = view.warehouse ? [new maplibregl.Marker({ element: dotElement('warehouse') }).setLngLat(view.warehouse).addTo(instance)] : [];
    markers.current = [...pinMarkers, ...warehouse];
  }, [view.pins, view.warehouse, loaded]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    meMarker.current?.remove();
    meMarker.current = position ? new maplibregl.Marker({ element: dotElement('me') }).setLngLat([position.longitude, position.latitude]).addTo(instance) : null;
  }, [position, loaded]);

  useEffect(() => {
    const instance = map.current;
    const bounds = boundsOf([...view.framing, ...(position ? [[position.longitude, position.latitude] as [number, number]] : [])]);
    if (!instance || !bounds || !padding) return;
    instance.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], { padding, duration: 600, maxZoom: 17 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-frame only when asked (fitNonce) or when the outing first arrives
  }, [fitNonce, view.pins.length, loaded, padding === null]);

  useFocusCamera(focusKey, padding, free => {
    const pin = view.pins.find(candidate => candidate.key === focusKey);
    // An offset, not `padding`: maplibre-gl keeps the padding and would add it to every later fitBounds.
    if (pin) map.current?.easeTo({ center: pin.coordinate, zoom: 16, offset: [0, (free.top - free.bottom) / 2], duration: 500 });
  });

  return <>
    {/* The header floats over the map's top edge: keep the attribution below it. */}
    <style>{`.maplibregl-ctrl-top-right{top:${padding?.top ?? 116}px}`}</style>
    <div ref={container} style={{ position: 'absolute', inset: 0 }} />
  </>;
}
