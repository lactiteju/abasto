import { describe, expect, test } from 'bun:test'
import { AppError } from '#/lib/errors'
import { warehouseRoles } from '#/modules/access/db/schema'
import { authorize, can } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'

const north = 'warehouse-north'
const south = 'warehouse-south'

const actor = (
  role: Actor['role'],
  assignments: Record<string, 'manager'> = {},
): Actor => ({
  userId: 'user-1',
  role,
  assignments: new Map(Object.entries(assignments)),
})

describe('warehouse roles', () => {
  test('manager is the only warehouse role', () => {
    expect([...warehouseRoles]).toEqual(['manager'])
  })
})

describe('catalog.cost', () => {
  test('only the owner may edit supplier costs', () => {
    expect(can(actor('owner'), 'catalog.cost')).toBe(true)
    expect(can(actor('staff', { [north]: 'manager' }), 'catalog.cost')).toBe(
      false,
    )
    expect(
      can(actor('staff', { [south]: 'manager' }), 'catalog.cost', north),
    ).toBe(false)
  })

  test('staff without a warehouse and customers may not', () => {
    expect(can(actor('staff'), 'catalog.cost')).toBe(false)
    expect(can(actor('customer'), 'catalog.cost')).toBe(false)
    expect(can(actor('customer', { [north]: 'manager' }), 'catalog.cost')).toBe(
      false,
    )
  })
})

describe('catalog.manage', () => {
  test('only the owner may manage the catalog and prices', () => {
    expect(can(actor('owner'), 'catalog.manage')).toBe(true)
    expect(can(actor('staff', { [north]: 'manager' }), 'catalog.manage')).toBe(
      false,
    )
  })

  test('staff without a warehouse and customers may not', () => {
    expect(can(actor('staff'), 'catalog.manage')).toBe(false)
    expect(can(actor('customer'), 'catalog.manage')).toBe(false)
    expect(
      can(actor('customer', { [north]: 'manager' }), 'catalog.manage'),
    ).toBe(false)
  })
})

describe('can', () => {
  test('the owner holds every permission in every warehouse', () => {
    const owner = actor('owner')
    for (const permission of [
      'catalog.manage',
      'warehouses.manage',
      'users.manage',
      'customers.manage',
      'riders.manage',
    ] as const) {
      expect(can(owner, permission)).toBe(true)
    }
    for (const permission of [
      'warehouse.view',
      'warehouse.operate',
      'warehouse.manage',
    ] as const) {
      expect(can(owner, permission, north)).toBe(true)
      expect(can(owner, permission, south)).toBe(true)
    }
  })

  test('a manager views, operates and manages only the assigned warehouse', () => {
    const manager = actor('staff', { [north]: 'manager' })
    expect(can(manager, 'warehouse.view', north)).toBe(true)
    expect(can(manager, 'warehouse.operate', north)).toBe(true)
    expect(can(manager, 'warehouse.manage', north)).toBe(true)
    expect(can(manager, 'warehouse.view', south)).toBe(false)
    expect(can(manager, 'warehouse.operate', south)).toBe(false)
    expect(can(manager, 'warehouse.manage', south)).toBe(false)
  })

  test('staff never hold owner-only permissions, whatever their assignments', () => {
    const manager = actor('staff', { [north]: 'manager', [south]: 'manager' })
    expect(can(manager, 'warehouses.manage')).toBe(false)
    expect(can(manager, 'users.manage')).toBe(false)
    expect(can(manager, 'customers.manage')).toBe(false)
    expect(can(manager, 'riders.manage')).toBe(false)
  })

  test('a warehouse permission without a warehouse is denied to staff', () => {
    expect(can(actor('staff', { [north]: 'manager' }), 'warehouse.view')).toBe(
      false,
    )
  })
})

describe('stock.adjust', () => {
  test('only the owner may adjust lot stock', () => {
    expect(can(actor('owner'), 'stock.adjust')).toBe(true)
    expect(can(actor('owner'), 'stock.adjust', north)).toBe(true)
  })

  test('warehouse managers and customers may not, in any warehouse', () => {
    const manager = actor('staff', { [north]: 'manager', [south]: 'manager' })
    expect(can(manager, 'stock.adjust')).toBe(false)
    expect(can(manager, 'stock.adjust', north)).toBe(false)
    expect(can(actor('customer'), 'stock.adjust', north)).toBe(false)
    expect(can(manager, 'warehouse.manage', north)).toBe(true)
  })
})

describe('authorize', () => {
  test('returns silently when the permission is held', () => {
    expect(() => authorize(actor('owner'), 'users.manage')).not.toThrow()
  })

  test('throws a forbidden AppError otherwise', () => {
    let error: unknown
    try {
      authorize(
        actor('staff', { [north]: 'manager' }),
        'warehouse.manage',
        south,
      )
    } catch (caught) {
      error = caught
    }
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).code).toBe('forbidden')
    expect((error as AppError).message).toBe(
      'No tienes permiso para esta acción.',
    )
  })
})

describe('categories.manage', () => {
  test('the owner and any warehouse manager may manage categories', () => {
    expect(can(actor('owner'), 'categories.manage')).toBe(true)
    expect(
      can(actor('staff', { [south]: 'manager' }), 'categories.manage'),
    ).toBe(true)
  })

  test('unassigned staff, riders and customers may not', () => {
    expect(can(actor('staff'), 'categories.manage')).toBe(false)
    for (const role of ['rider', 'customer'] as const) {
      expect(
        can(actor(role, { [north]: 'manager' }), 'categories.manage'),
      ).toBe(false)
    }
  })
})
