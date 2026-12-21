import { describe, expect, test } from 'bun:test'
import {
  angleAround,
  assignStops,
  distanceToPathKm,
} from '#/modules/deliveries/lib/plan-assignment'

const wh = { latitude: 19, longitude: -99 }
const stop = (id: string, dLat: number, dLng: number) => ({
  id,
  point: { latitude: 19 + dLat, longitude: -99 + dLng },
})

describe('distanceToPathKm', () => {
  const path = [
    [-99, 19],
    [-99, 19.1],
  ]
  test('is ~0 on the path and projects onto segments', () => {
    expect(
      distanceToPathKm({ latitude: 19.05, longitude: -99 }, path),
    ).toBeLessThan(0.01)
    // 0.01° of longitude ≈ 1.05 km at this latitude
    const km = distanceToPathKm({ latitude: 19.05, longitude: -98.99 }, path)
    expect(km).toBeGreaterThan(1)
    expect(km).toBeLessThan(1.2)
  })
  test('clamps to the endpoints and handles degenerate paths', () => {
    const beyond = distanceToPathKm({ latitude: 19.2, longitude: -99 }, path)
    expect(beyond).toBeGreaterThan(10)
    expect(distanceToPathKm(wh, [])).toBe(Infinity)
    expect(distanceToPathKm(wh, [[-99, 19.01]])).toBeGreaterThan(1)
  })
})

describe('angleAround', () => {
  test('sweeps counter-clockwise from east in 0..2π', () => {
    expect(angleAround(wh, stop('e', 0, 1).point)).toBeCloseTo(0)
    expect(angleAround(wh, stop('n', 1, 0).point)).toBeCloseTo(Math.PI / 2)
    expect(angleAround(wh, stop('s', -1, 0).point)).toBeCloseTo(1.5 * Math.PI)
  })
})

describe('assignStops', () => {
  test('sweep splits contiguous slices balanced by count', () => {
    const stops = [
      stop('e1', 0, 1),
      stop('n1', 1, 0),
      stop('w1', 0, -1),
      stop('s1', -1, 0),
      stop('e2', 0.1, 1),
    ]
    const out = assignStops(wh, [{ id: 'r1' }, { id: 'r2' }], stops)
    expect(out.get('r1')).toEqual(['e1', 'e2', 'n1'])
    expect(out.get('r2')).toEqual(['w1', 's1'])
  })

  test('stops near a habitual path go to that rider, the rest are swept', () => {
    const north = {
      id: 'north',
      path: [
        [-99, 19],
        [-99, 19.5],
      ],
    }
    const stops = [
      stop('onWay', 0.3, 0.005),
      stop('south', -0.3, 0),
      stop('far', 0.3, 0.5),
    ]
    const out = assignStops(wh, [north, { id: 'free' }], stops)
    expect(out.get('north')).toEqual(['onWay'])
    expect(out.get('free')?.sort()).toEqual(['far', 'south'])
  })

  test('when every rider has a path, leftovers go to the nearest path', () => {
    const a = {
      id: 'a',
      path: [
        [-99.5, 19],
        [-99.5, 19.5],
      ],
    }
    const b = {
      id: 'b',
      path: [
        [-98.5, 19],
        [-98.5, 19.5],
      ],
    }
    const out = assignStops(
      wh,
      [a, b],
      [stop('x', 0.2, -0.3), stop('y', 0.2, 0.3)],
    )
    expect(out.get('a')).toEqual(['x'])
    expect(out.get('b')).toEqual(['y'])
  })

  test('no stops and no riders are fine', () => {
    expect(assignStops(wh, [{ id: 'r' }], []).get('r')).toEqual([])
    expect(assignStops(wh, [], [stop('a', 0, 1)]).size).toBe(0)
  })
})
