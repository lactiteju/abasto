import { describe, expect, test } from 'bun:test'

import {
  effectiveWarehouse,
  withExplicitWarehouse,
} from '#/modules/reports/lib/warehouse-filter'

describe('effectiveWarehouse', () => {
  test('defaults to the active warehouse', () => {
    expect(effectiveWarehouse(undefined, 'arcelia')).toBe('arcelia')
  })
  test('todos means no filter, even with an active warehouse', () => {
    expect(effectiveWarehouse('todos', 'arcelia')).toBeUndefined()
  })
  test('an explicit id wins over the active one', () => {
    expect(effectiveWarehouse('otro', 'arcelia')).toBe('otro')
  })
  test('no active warehouse and no param means no filter', () => {
    expect(effectiveWarehouse(undefined, null)).toBeUndefined()
  })
})

describe('withExplicitWarehouse', () => {
  test('clearing becomes todos', () => {
    expect(
      withExplicitWarehouse<{ almacen?: string }>({ almacen: undefined }),
    ).toEqual({
      almacen: 'todos',
    })
  })
  test('keeps an id and unrelated patches', () => {
    expect(withExplicitWarehouse({ almacen: 'a' })).toEqual({ almacen: 'a' })
    expect(withExplicitWarehouse({})).toEqual({})
  })
})
