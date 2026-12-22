import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { mapStyle } from '@/lib/map-style';
import type { PinMapProps } from './pin-map.types';

// Metro cannot bundle the worker: it is copied to /public by scripts/copy-maplibre-worker.js.
maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');

/** Web map (maplibre-gl) with the same style as the native one. */
export default function PinMap({ initialView, target, onMoveStart, onCenterChange }: PinMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const startRef = useRef(onMoveStart);
  const changeRef = useRef(onCenterChange);
  useEffect(() => { startRef.current = onMoveStart; changeRef.current = onCenterChange; });

  useEffect(() => {
    if (!container.current) return;
    const instance = new maplibregl.Map({
      container: container.current,
      style: mapStyle as maplibregl.StyleSpecification | string,
      center: initialView.center,
      zoom: initialView.zoom,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    instance.touchZoomRotate.disableRotation();
    instance.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
    instance.on('movestart', () => startRef.current());
    instance.on('moveend', () => {
      const { lat, lng } = instance.getCenter().wrap();
      changeRef.current({ lat, lng });
    });
    map.current = instance;
    return () => { instance.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the map is created once
  }, []);

  useEffect(() => {
    if (target) map.current?.easeTo({ center: [target.point.lng, target.point.lat], zoom: 16, duration: 500 });
  }, [target]);

  return <div ref={container} style={{ position: 'absolute', inset: 0 }} />;
}
