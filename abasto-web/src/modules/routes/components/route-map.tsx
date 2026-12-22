import 'maplibre-gl/dist/maplibre-gl.css'

import { useEffect, useMemo, useRef, useState } from 'react'
import type * as MapLibre from 'maplibre-gl'
import type { GeoJSONSource, Map as MapLibreMap, Marker } from 'maplibre-gl'

import { env } from '#/env'
import { cn } from '#/lib/utils/cn'
import { loadMapLibre } from '#/modules/routes/lib/load-maplibre'
import { mapStyle } from '#/modules/routes/lib/map-style'
import type { DraftPoint } from '#/modules/routes/lib/route-draft'
import {
  buildMapPaths,
  diffPathIds,
  fitCoordinates,
  pathCasingId,
  pathLineId,
  pathPaint,
  pathSourceId,
} from '#/modules/routes/lib/route-map-layers'
import type { MapPath, OtherRoute } from '#/modules/routes/lib/route-map-layers'
import { riderMarkerElement } from '#/modules/routes/lib/rider-marker'
import type { RiderMarker } from '#/modules/routes/lib/rider-marker'

type Origin = { latitude: number; longitude: number }

type RouteMapProps = {
  /** Null: no warehouse yet; the map starts on a default view. */
  origin: Origin | null
  points: ReadonlyArray<
    Pick<DraftPoint, 'latitude' | 'longitude' | 'label'> & {
      /** Pin text instead of the 1-based index. */
      text?: string
      /** Pin fill instead of the default raspberry. */
      color?: string
    }
  >
  /** GeoJSON LineString coordinates ([lng, lat]); null hides the path. */
  path: ReadonlyArray<ReadonlyArray<number>> | null
  /** The path no longer matches the points: drawn faded. */
  stale?: boolean
  /** Id of the route being shown/edited; keys its path layers. */
  routeId?: string
  /** Line color of the route (palette color). */
  color?: string
  /** Other routes drawn thinner and faded, without numbered markers. */
  others?: ReadonlyArray<OtherRoute>
  /** Called when the line of another route is clicked (instead of adding a point). */
  onSelectRoute?: (routeId: string) => void
  /** Riders drawn as car pills at their latest position. */
  riders?: ReadonlyArray<RiderMarker>
  /** Index of the point to emphasize (hovered in the list). */
  highlight?: number | null
  /** Changing it fits the view to the markers and paths again. */
  fitKey?: string
  /** Without both handlers the map is read-only. */
  onAdd?: (latitude: number, longitude: number) => void
  onMove?: (index: number, latitude: number, longitude: number) => void
  className?: string
}

/** Tejupilco, Estado de México: view while the warehouse has no location. */
const defaultView = { latitude: 18.906, longitude: -100.152, zoom: 9 }

const DEFAULT_COLOR = '#5b2a86'

function pin(text: string, className: string, label: string) {
  const element = document.createElement('div')
  element.className = className
  element.textContent = text
  element.setAttribute('role', 'img')
  element.setAttribute('aria-label', label)
  return element
}

type LineData = Parameters<GeoJSONSource['setData']>[0]

const emptyLine: LineData = {
  type: 'FeatureCollection',
  features: [],
}

function lineFeature(path: MapPath['path']): LineData {
  return {
    type: 'Feature',
    properties: {},
    geometry: {
      type: 'LineString',
      coordinates: path ? path.map((pair) => [...pair]) : [],
    },
  }
}

/** Id of the non-selected route whose line is under the pointer, if any. */
function otherRouteAt(
  map: MapLibreMap,
  point: { x: number; y: number },
  paths: ReadonlyArray<MapPath>,
) {
  const layers = paths
    .filter(({ selected }) => !selected)
    .map(({ id }) => pathLineId(id))
    .filter((id) => map.getLayer(id))
  if (!layers.length) return null
  const box: [[number, number], [number, number]] = [
    [point.x - 6, point.y - 6],
    [point.x + 6, point.y + 6],
  ]
  const layer = map.queryRenderedFeatures(box, { layers }).at(0)?.layer.id
  return paths.find(({ id }) => pathLineId(id) === layer)?.id ?? null
}

const warehousePin =
  'flex size-8 items-center justify-center rounded-md border-2 border-white bg-[#5b2a86] text-xs font-bold text-white shadow-md'
const pointPin =
  'flex size-7 cursor-grab items-center justify-center rounded-full border-2 border-white bg-[#c81d4e] text-xs font-bold text-white shadow-md'

/** MapLibre map; rendered only in the browser (the library needs `window`). */
export function RouteMap({
  origin,
  points,
  path,
  stale = false,
  routeId,
  color = DEFAULT_COLOR,
  others,
  onSelectRoute,
  riders,
  highlight = null,
  fitKey,
  onAdd,
  onMove,
  className,
}: RouteMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markers = useRef<Array<Marker>>([])
  const riderMarkers = useRef<Array<Marker>>([])
  const library = useRef<typeof MapLibre | null>(null)
  const handlers = useRef({ onAdd, onMove, onSelectRoute })
  handlers.current = { onAdd, onMove, onSelectRoute }
  const paths = useMemo(
    () => buildMapPaths({ selectedId: routeId, color, path, stale, others }),
    [routeId, color, path, stale, others],
  )
  const pathsRef = useRef(paths)
  pathsRef.current = paths
  const drawn = useRef(new Set<string>())
  const editable = Boolean(onAdd && onMove)
  const fitted = useRef(false)
  const fittedKey = useRef(fitKey)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    let map: MapLibreMap | undefined
    void loadMapLibre().then((maplibre) => {
      if (cancelled || !container.current) return
      library.current = maplibre
      const instance = new maplibre.Map({
        container: container.current,
        style: mapStyle(env.VITE_MAPTILER_KEY),
        center: origin
          ? [origin.longitude, origin.latitude]
          : [defaultView.longitude, defaultView.latitude],
        zoom: origin ? 12 : defaultView.zoom,
      })
      map = instance
      instance.addControl(new maplibre.NavigationControl(), 'top-right')
      instance.on('click', (event) => {
        const hit = otherRouteAt(instance, event.point, pathsRef.current)
        if (hit) handlers.current.onSelectRoute?.(hit)
        else handlers.current.onAdd?.(event.lngLat.lat, event.lngLat.lng)
      })
      instance.on('mousemove', (event) => {
        if (!handlers.current.onSelectRoute) return
        instance.getCanvas().style.cursor = otherRouteAt(
          instance,
          event.point,
          pathsRef.current,
        )
          ? 'pointer'
          : ''
      })
      instance.on('load', () => {
        mapRef.current = instance
        setReady(true)
      })
    })
    return () => {
      cancelled = true
      setReady(false)
      drawn.current.clear()
      mapRef.current = null
      map?.remove()
    }
    // The map is created once; origin only matters for the first view.
  }, [])

  useEffect(() => {
    const map = mapRef.current
    const maplibre = library.current
    if (!ready || !map || !maplibre) return
    markers.current.forEach((marker) => marker.remove())
    const originMarker = origin
      ? new maplibre.Marker({ element: pin('A', warehousePin, 'Almacén') })
          .setLngLat([origin.longitude, origin.latitude])
          .addTo(map)
      : null
    const pointMarkers = points.map((point, index) => {
      const element = pin(
        point.text ?? String(index + 1),
        pointPin,
        point.label
          ? `Punto ${index + 1}: ${point.label}`
          : `Punto ${index + 1}`,
      )
      if (point.color) element.style.backgroundColor = point.color
      element.addEventListener('click', (event) => event.stopPropagation())
      const marker = new maplibre.Marker({ element, draggable: editable })
        .setLngLat([point.longitude, point.latitude])
        .addTo(map)
      marker.on('dragend', () => {
        const { lat, lng } = marker.getLngLat()
        handlers.current.onMove?.(index, lat, lng)
      })
      return marker
    })
    markers.current = [...(originMarker ? [originMarker] : []), ...pointMarkers]
    if (fittedKey.current !== fitKey) {
      fittedKey.current = fitKey
      fitted.current = false
    }
    if (!fitted.current) {
      fitted.current = true
      const coordinates = fitCoordinates({
        origin,
        points,
        paths: pathsRef.current,
      })
      if (coordinates.length > 1) {
        const bounds = new maplibre.LngLatBounds(coordinates[0], coordinates[0])
        coordinates.forEach((coordinate) => bounds.extend(coordinate))
        map.fitBounds(bounds, { padding: 60, duration: 0, maxZoom: 15 })
      }
    }
  }, [ready, origin, points, editable, fitKey])

  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const { add, remove } = diffPathIds(drawn.current, paths)
    for (const id of remove) {
      if (map.getLayer(pathLineId(id))) map.removeLayer(pathLineId(id))
      if (map.getLayer(pathCasingId(id))) map.removeLayer(pathCasingId(id))
      if (map.getSource(pathSourceId(id))) map.removeSource(pathSourceId(id))
      drawn.current.delete(id)
    }
    for (const id of add) {
      map.addSource(pathSourceId(id), { type: 'geojson', data: emptyLine })
      for (const layer of [pathCasingId(id), pathLineId(id)])
        map.addLayer({
          id: layer,
          type: 'line',
          source: pathSourceId(id),
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color':
              layer === pathCasingId(id) ? '#ffffff' : DEFAULT_COLOR,
          },
        })
      drawn.current.add(id)
    }
    for (const item of paths) {
      map
        .getSource<GeoJSONSource>(pathSourceId(item.id))
        ?.setData(lineFeature(item.path))
      const paint = pathPaint(item)
      map.setPaintProperty(pathLineId(item.id), 'line-color', item.color)
      map.setPaintProperty(pathLineId(item.id), 'line-width', paint.width)
      map.setPaintProperty(pathLineId(item.id), 'line-opacity', paint.opacity)
      map.setPaintProperty(
        pathLineId(item.id),
        'line-dasharray',
        // `undefined` restores the solid default; a zero gap ([1, 0]) hides the line.
        item.stale ? [2, 2] : undefined,
      )
      map.setPaintProperty(
        pathCasingId(item.id),
        'line-width',
        paint.casingWidth,
      )
      map.setPaintProperty(
        pathCasingId(item.id),
        'line-opacity',
        paint.casingOpacity,
      )
    }
    // Selected route on top: layers are moved last, others stay beneath.
    for (const item of paths.filter(({ selected }) => selected)) {
      map.moveLayer(pathCasingId(item.id))
      map.moveLayer(pathLineId(item.id))
    }
  }, [ready, paths])

  useEffect(() => {
    const map = mapRef.current
    const maplibre = library.current
    if (!ready || !map || !maplibre) return
    riderMarkers.current.forEach((marker) => marker.remove())
    riderMarkers.current = (riders ?? []).map((rider) =>
      new maplibre.Marker({ element: riderMarkerElement(rider) })
        .setLngLat([rider.longitude, rider.latitude])
        .addTo(map),
    )
  }, [ready, riders])

  useEffect(() => {
    markers.current.slice(origin ? 1 : 0).forEach((marker, index) => {
      const on = index === highlight
      marker.getElement().classList.toggle('ring-4', on)
      marker.getElement().classList.toggle('ring-[#c81d4e]/40', on)
      marker.getElement().style.zIndex = on ? '2' : ''
    })
  }, [highlight, ready, points, editable, origin])

  return (
    <div
      ref={container}
      role="application"
      aria-label={
        editable
          ? 'Mapa del recorrido. Haz clic para agregar un punto.'
          : 'Mapa del recorrido'
      }
      className={cn(
        'h-[360px] w-full overflow-hidden rounded-[12px] border border-[#eee7e0] bg-[#f6efe6]',
        className,
      )}
    />
  )
}
