import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type * as MapLibre from 'maplibre-gl'

let loading: Promise<typeof MapLibre> | undefined

/**
 * Loads maplibre-gl once and points it at a Vite-built worker. Vite's dev
 * pre-bundling drops the worker file maplibre resolves with `new URL(...)`
 * (HTTP 504 → no tiles, no 'load' event, no path layer), so it is set here.
 */
export function loadMapLibre() {
  loading ??= import('maplibre-gl').then((maplibre) => {
    maplibre.setWorkerUrl(workerUrl)
    return maplibre
  })
  return loading
}
