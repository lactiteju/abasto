import { describe, expect, test } from 'bun:test'

import {
  SELECTED_PATH_ID,
  buildMapPaths,
  diffPathIds,
  fitCoordinates,
  pathCasingId,
  pathLineId,
  pathPaint,
} from '#/modules/routes/lib/route-map-layers'

const line = [
  [-100, 19],
  [-100.1, 19.1],
]

describe('buildMapPaths', () => {
  test('puts the selected path last with its own color', () => {
    const paths = buildMapPaths({
      selectedId: 'b',
      color: '#c81d4e',
      path: line,
      others: [
        { id: 'a', color: '#5b2a86', path: line },
        { id: 'c', color: '#2f7d32', path: null },
      ],
    })
    expect(paths.map(({ id, selected }) => [id, selected])).toEqual([
      ['a', false],
      ['c', false],
      ['b', true],
    ])
    expect(paths[2].color).toBe('#c81d4e')
  })

  test('draws the selected route once even if listed among the others', () => {
    const paths = buildMapPaths({
      selectedId: 'a',
      color: '#111111',
      path: null,
      others: [{ id: 'a', color: '#222222', path: line }],
    })
    expect(paths).toHaveLength(1)
    expect(paths[0]).toMatchObject({
      id: 'a',
      color: '#111111',
      selected: true,
    })
  })

  test('without a route id uses a stable key (single-route map)', () => {
    const [path] = buildMapPaths({ color: '#5b2a86', path: line, stale: true })
    expect(path).toMatchObject({ id: SELECTED_PATH_ID, stale: true })
  })
})

describe('diffPathIds', () => {
  test('adds new routes, updates kept ones and removes the gone', () => {
    expect(diffPathIds(['a', 'b'], [{ id: 'b' }, { id: 'c' }])).toEqual({
      add: ['c'],
      update: ['b'],
      remove: ['a'],
    })
  })

  test('removes everything when there are no paths', () => {
    expect(diffPathIds(['a'], [])).toEqual({
      add: [],
      update: [],
      remove: ['a'],
    })
  })
})

describe('pathPaint', () => {
  test('selected is thicker, cased and more opaque than the others', () => {
    const selected = pathPaint({ selected: true, stale: false })
    const other = pathPaint({ selected: false, stale: false })
    expect(selected.width).toBeGreaterThan(other.width)
    expect(selected.opacity).toBeGreaterThan(other.opacity)
    expect(selected.casingWidth).toBeGreaterThan(0)
    expect(other.casingWidth).toBe(0)
  })

  test('a stale selected path fades', () => {
    expect(pathPaint({ selected: true, stale: true }).opacity).toBeLessThan(
      pathPaint({ selected: true, stale: false }).opacity,
    )
  })
})

describe('ids and bounds', () => {
  test('layer ids are keyed by route', () => {
    expect(pathLineId('a')).not.toBe(pathLineId('b'))
    expect(pathCasingId('a')).not.toBe(pathLineId('a'))
  })

  test('fit covers the warehouse, points and every path', () => {
    const coordinates = fitCoordinates({
      origin: { latitude: 19, longitude: -100 },
      points: [{ latitude: 19.5, longitude: -100.5 }],
      paths: [{ path: line }, { path: null }],
    })
    expect(coordinates).toEqual([
      [-100, 19],
      [-100.5, 19.5],
      [-100, 19],
      [-100.1, 19.1],
    ])
  })
})
