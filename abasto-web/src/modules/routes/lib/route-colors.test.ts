import { describe, expect, test } from 'bun:test'

import {
  DEFAULT_ROUTE_COLOR,
  ROUTE_COLORS,
  isRouteColor,
  nextRouteColor,
} from '#/modules/routes/lib/route-colors'

describe('route palette', () => {
  test('has unique hex colors', () => {
    const values = ROUTE_COLORS.map(({ value }) => value)
    expect(new Set(values).size).toBe(values.length)
    values.forEach((value) => expect(value).toMatch(/^#[0-9a-f]{6}$/))
    expect(isRouteColor(DEFAULT_ROUTE_COLOR)).toBe(true)
  })

  test('rejects colors outside the palette', () => {
    expect(isRouteColor('#123456')).toBe(false)
    expect(isRouteColor('red')).toBe(false)
  })
})

describe('nextRouteColor', () => {
  test('starts with the first color', () => {
    expect(nextRouteColor([])).toBe(ROUTE_COLORS[0].value)
  })

  test('skips used colors, in palette order', () => {
    expect(nextRouteColor([ROUTE_COLORS[0].value])).toBe(ROUTE_COLORS[1].value)
    expect(nextRouteColor([ROUTE_COLORS[0].value, ROUTE_COLORS[2].value])).toBe(
      ROUTE_COLORS[1].value,
    )
  })

  test('ignores colors that are not in the palette', () => {
    expect(nextRouteColor(['#000000'])).toBe(ROUTE_COLORS[0].value)
  })

  test('when all are used, picks the least used', () => {
    const all = ROUTE_COLORS.map(({ value }) => value)
    expect(nextRouteColor(all)).toBe(ROUTE_COLORS[0].value)
    expect(nextRouteColor([...all, ROUTE_COLORS[0].value])).toBe(
      ROUTE_COLORS[1].value,
    )
  })
})
