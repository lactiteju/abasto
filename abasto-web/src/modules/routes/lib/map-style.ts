import type { StyleSpecification } from 'maplibre-gl'

const maptiler = (key: string) =>
  `https://api.maptiler.com/maps/streets-v2/style.json?key=${encodeURIComponent(key)}`

/** Dev-only fallback: public OSM tiles are not meant for production traffic. */
export const rasterFallbackStyle: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
}

/** MapTiler streets when a key is configured; the raster fallback otherwise. */
export function mapStyle(maptilerKey?: string): string | StyleSpecification {
  return maptilerKey ? maptiler(maptilerKey) : rasterFallbackStyle
}
