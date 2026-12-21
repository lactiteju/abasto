import { describe, expect, test } from 'bun:test'
import { routeLabel } from '#/modules/riders/lib/route-label'

describe('routeLabel', () => {
  test('prefixes a plain name', () => {
    expect(routeLabel('Norte')).toBe('Ruta Norte')
  })
  test('does not repeat the word when the name already starts with it', () => {
    expect(routeLabel('Ruta Poniente y Sur')).toBe('Ruta Poniente y Sur')
    expect(routeLabel('  ruta 2 ')).toBe('ruta 2')
  })
  test('does not mistake a longer word for the prefix', () => {
    expect(routeLabel('Rutina')).toBe('Ruta Rutina')
  })
})
