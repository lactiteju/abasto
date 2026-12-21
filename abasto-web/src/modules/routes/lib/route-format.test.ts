import { describe, expect, test } from 'bun:test'

import { formatKm, formatMinutes } from '#/modules/routes/lib/route-format'
import { mapStyle, rasterFallbackStyle } from '#/modules/routes/lib/map-style'

describe('route format', () => {
  test('km and minutes', () => {
    expect(formatKm(12.34)).toBe('12.3 km')
    expect(formatKm(null)).toBe('—')
    expect(formatMinutes(null)).toBe('—')
    expect(formatMinutes(44.6)).toBe('45 min')
    expect(formatMinutes(60)).toBe('1 h')
    expect(formatMinutes(135)).toBe('2 h 15 min')
  })
})

describe('map style', () => {
  test('uses MapTiler with a key and the raster fallback without', () => {
    expect(mapStyle('abc')).toBe(
      'https://api.maptiler.com/maps/streets-v2/style.json?key=abc',
    )
    expect(mapStyle(undefined)).toBe(rasterFallbackStyle)
  })
})
