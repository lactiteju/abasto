import { describe, expect, test } from 'bun:test'
import { riderMarkers, runSignal } from '#/modules/deliveries/lib/live-view'

const now = new Date('2026-12-22T12:30:00Z')
const run = {
  id: 'r1',
  riderId: 'a',
  riderName: 'Rosa Pérez',
  color: '#c81d4e',
}
const fix = (minutesAgo: number) => ({
  riderId: 'a',
  latitude: 19,
  longitude: -99,
  heading: 90,
  recordedAt: new Date(now.getTime() - minutesAgo * 60_000),
})

describe('runSignal', () => {
  test('says «Sin señal» without a fix', () => {
    expect(runSignal('a', [], now)).toEqual({
      label: 'Sin señal',
      stale: false,
      position: null,
    })
  })
  test('is fresh up to 10 min and stale after', () => {
    expect(runSignal('a', [fix(2)], now)).toMatchObject({
      label: 'hace 2 min',
      stale: false,
    })
    expect(runSignal('a', [fix(12)], now)).toMatchObject({ stale: true })
  })
})

describe('riderMarkers', () => {
  test('places a car only for riders with a fix', () => {
    const other = { ...run, id: 'r2', riderId: 'b', riderName: 'Luis' }
    const markers = riderMarkers([run, other], [fix(1)], now)
    expect(markers).toHaveLength(1)
    expect(markers[0]).toMatchObject({
      id: 'a',
      initials: 'RP',
      heading: 90,
      stale: false,
      age: 'hace 1 min',
    })
  })
  test('marks an old fix as stale', () => {
    expect(riderMarkers([run], [fix(15)], now)[0].stale).toBe(true)
  })
})
