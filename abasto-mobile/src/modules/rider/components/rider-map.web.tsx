import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { boundsOf, type MapPin, type RiderMapProps } from '../lib/map-data';
import { mapStyle } from '../lib/map-style';

// Metro cannot bundle the worker: it is copied to /public by scripts/copy-maplibre-worker.js.
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

const PATHS = 'paths';
const FIT_PADDING = { top: 120, right: 40, bottom: 300, left: 40 };

function pinElement(pin: MapPin, onPress: (pinKey: string) => void) {
  const size = pin.selected ? 40 : 32;
  const element = document.createElement('button');
  element.type = 'button';
  element.setAttribute('aria-label', `Parada ${pin.label}`);
  element.textContent = pin.label;
  Object.assign(element.style, {
    width: `${size}px`, height: `${size}px`, borderRadius: '50%', background: pin.color, color: '#fff',
    border: `${pin.selected ? 4 : 3}px solid #fff`, font: `800 ${pin.selected ? 17 : 14}px Inter, sans-serif`,
    boxShadow: '0 1px 4px rgba(0,0,0,.4)', cursor: 'pointer', padding: '0',
  });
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
export default function RiderMap({ view, position, fitNonce, focusKey, onPinPress }: RiderMapProps) {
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
    if (!instance || !bounds) return;
    instance.fitBounds([[bounds[0], bounds[1]], [bounds[2], bounds[3]]], { padding: FIT_PADDING, duration: 600, maxZoom: 17 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-frame only when asked (fitNonce) or when the outing first arrives
  }, [fitNonce, view.pins.length, loaded]);

  useEffect(() => {
    const pin = view.pins.find(candidate => candidate.key === focusKey);
    if (pin) map.current?.easeTo({ center: pin.coordinate, zoom: 16, duration: 500 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new focus key moves the camera
  }, [focusKey]);

  return <>
    {/* The header floats over the map's top edge: keep the attribution below it. */}
    <style>{'.maplibregl-ctrl-top-right{top:116px}'}</style>
    <div ref={container} style={{ position: 'absolute', inset: 0 }} />
  </>;
}
