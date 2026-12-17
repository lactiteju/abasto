import { describe, expect, test } from 'bun:test'
import {
  hasWarehouseChoice,
  pickWarehouse,
} from '#/modules/warehouses/lib/warehouse-choice'

const warehouse = (id: string) => ({ id, name: `Almacén ${id}` })

describe('hasWarehouseChoice', () => {
  test('a user with a single warehouse gets no selector', () => {
    expect(hasWarehouseChoice([warehouse('a')])).toBe(false)
  })

  test('a user with no warehouse gets no selector', () => {
    expect(hasWarehouseChoice([])).toBe(false)
  })

  test('a user covering two or more warehouses keeps the selector', () => {
    expect(hasWarehouseChoice([warehouse('a'), warehouse('b')])).toBe(true)
    expect(
      hasWarehouseChoice([warehouse('a'), warehouse('b'), warehouse('c')]),
    ).toBe(true)
  })
})

describe('pickWarehouse', () => {
  const list = [
    { id: 'a', isDefault: false },
    { id: 'b', isDefault: true },
    { id: 'c', isDefault: false },
  ]
  const id = (choice: Parameters<typeof pickWarehouse>[1]) =>
    pickWarehouse(list, choice)?.id

  test('the query param wins over the cookie', () => {
    expect(id({ requestedId: 'c', cookieId: 'a' })).toBe('c')
  })

  test('the cookie wins over the default', () => {
    expect(id({ cookieId: 'a' })).toBe('a')
  })

  test('without cookie, the business default is used', () => {
    expect(id({})).toBe('b')
  })

  test('an invalid cookie or query falls through to the default', () => {
    expect(id({ requestedId: 'zzz', cookieId: 'gone' })).toBe('b')
    expect(id({ requestedId: 'zzz', cookieId: 'a' })).toBe('a')
  })

  test('without a default, the first one is used', () => {
    expect(pickWarehouse([{ id: 'x' }, { id: 'y' }])?.id).toBe('x')
  })

  test('an empty list selects nothing', () => {
    expect(pickWarehouse([], { cookieId: 'a' })).toBeUndefined()
  })
})
