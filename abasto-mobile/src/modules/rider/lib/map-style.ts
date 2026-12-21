/** Same tiles as abasto-web: MapTiler streets with `EXPO_PUBLIC_MAPTILER_KEY`, public OSM raster otherwise (dev only). */
const maptilerKey = process.env.EXPO_PUBLIC_MAPTILER_KEY;

const rasterFallbackStyle = {
  version: 8 as const,
  sources: {
    osm: {
      type: 'raster' as const,
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [{ id: 'osm', type: 'raster' as const, source: 'osm' }],
};

export const mapStyle = maptilerKey ? `https://api.maptiler.com/maps/streets-v2/style.json?key=${encodeURIComponent(maptilerKey)}` : rasterFallbackStyle;
