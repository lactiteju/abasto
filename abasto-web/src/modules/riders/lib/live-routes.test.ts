import { expect, test } from 'bun:test'
import { routePins, visitProgress } from '#/modules/riders/lib/live-routes'

const outing = {
  route: {
    id: 'r',
    name: 'Norte',
    color: '#c81d4e',
    path: null,
    points: [
      { id: 'a', latitude: 1, longitude: 2, label: 'Tienda', visited: true },
      { id: 'b', latitude: 3, longitude: 4, label: '', visited: false },
    ],
  },
}

test('progress counts visited points', () => {
  expect(visitProgress(outing)).toBe('1 de 2')
  expect(visitProgress({ route: null })).toBeNull()
})

test('pins are green when visited and route-colored otherwise', () => {
  expect(routePins(outing).map((pin) => [pin.text, pin.color])).toEqual([
    ['1', '#2f6b5a'],
    ['2', '#c81d4e'],
  ])
  expect(routePins({ route: null })).toEqual([])
})
