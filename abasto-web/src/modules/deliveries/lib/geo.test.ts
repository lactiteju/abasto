import { describe, expect, test } from 'bun:test'
import { distanceKm, feeForDistance } from '#/modules/deliveries/lib/geo'

describe('distanceKm', () => {
  test('same point is zero', () => {
    const p = { latitude: 19.4326, longitude: -99.1332 }
    expect(distanceKm(p, p)).toBe(0)
  })

  test('one degree of latitude is about 111.2 km', () => {
    expect(
      distanceKm(
        { latitude: 19, longitude: -99 },
        { latitude: 20, longitude: -99 },
      ),
    ).toBeCloseTo(111.2, 1)
  })

  test('is symmetric', () => {
    const a = { latitude: 19.43, longitude: -99.13 }
    const b = { latitude: 19.5, longitude: -99.2 }
    expect(distanceKm(a, b)).toBe(distanceKm(b, a))
  })
})

describe('feeForDistance', () => {
  const rings = [
    { maxKm: 10, feeCents: 6000 },
    { maxKm: 3, feeCents: 2500 },
  ]
  test('smallest ring that reaches the customer wins, any order', () => {
    expect(feeForDistance(rings, 0.5)).toBe(2500)
    expect(feeForDistance(rings, 3)).toBe(2500)
    expect(feeForDistance(rings, 3.01)).toBe(6000)
    expect(feeForDistance(rings, 10)).toBe(6000)
  })
  test('beyond the last ring there is no fee', () => {
    expect(feeForDistance(rings, 10.01)).toBeNull()
    expect(feeForDistance([], 1)).toBeNull()
  })
})
