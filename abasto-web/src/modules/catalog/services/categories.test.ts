import { beforeEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import type { Actor } from '#/modules/access/lib/policy'
import { products } from '#/modules/catalog/db/schema'
import {
  createCategory,
  deleteCategory,
  listCategories,
  moveCategory,
  requireCategory,
  requireCategoryChange,
  updateCategory,
} from '#/modules/catalog/services/categories'
import { createProduct } from '#/modules/catalog/services/products'
import { errorOf, setupActors } from '#/modules/catalog/services/testing'
import { setupInventory } from '#/modules/inventory/services/testing'

beforeEach(() => resetDatabase(db))

const product = (owner: Actor, sku: string, category: string) =>
  createProduct(owner, {
    name: sku,
    sku,
    category,
    unit: 'piezas',
    presentations: [{ name: 'Pieza', factor: 1 }],
    defaultIndex: 0,
  })

const categoryOf = async (id: string) =>
  (await db.select().from(products).where(eq(products.id, id)))[0]?.category

const summary = async (actor: Actor) =>
  (await listCategories(actor)).map((c) => [c.name, c.icon, c.productCount])

describe('createCategory', () => {
  test('stores a trimmed name at the end of the list with no products', async () => {
    const { owner, staff } = await setupActors()
    const dairy = await createCategory(owner, {
      name: ' Lácteos ',
      icon: 'dairy',
    })
    await createCategory(owner, { name: 'Bebidas', icon: 'beverages' })
    expect(dairy).toMatchObject({ name: 'Lácteos', icon: 'dairy' })
    expect(await summary(staff)).toEqual([
      ['Lácteos', 'dairy', 0],
      ['Bebidas', 'beverages', 0],
    ])
  })

  test.each([
    [
      '  lácteos ',
      'dairy',
      'conflict',
      'Ya existe una categoría con ese nombre.',
    ],
    ['   ', 'dairy', 'invalid', 'Escribe el nombre de la categoría.'],
    ['Otra', 'rocket', 'invalid', 'Elige un icono de la lista.'],
  ])(
    'rejects %p / %p and stores nothing',
    async (name, icon, code, message) => {
      const { owner } = await setupActors()
      await createCategory(owner, { name: 'Lácteos', icon: 'dairy' })
      const error = await errorOf(() => createCategory(owner, { name, icon }))
      expect([error.code, error.message]).toEqual([code, message])
      expect(await summary(owner)).toEqual([['Lácteos', 'dairy', 0]])
    },
  )
})

describe('updateCategory', () => {
  test('renaming updates the products that use it; other products stay', async () => {
    const { owner } = await setupActors()
    const dairy = await createCategory(owner, {
      name: 'Lácteos',
      icon: 'dairy',
    })
    const milk = await product(owner, 'L-1', 'Lácteos')
    const cola = await product(owner, 'B-1', 'Bebidas')
    await updateCategory(owner, dairy.id, { name: 'Leche y más', icon: 'milk' })
    expect(await categoryOf(milk.id)).toBe('Leche y más')
    expect(await categoryOf(cola.id)).toBe('Bebidas')
    expect(await summary(owner)).toEqual([['Leche y más', 'milk', 1]])
  })

  test('a duplicate name, unknown icon or unknown id changes nothing', async () => {
    const { owner } = await setupActors()
    await createCategory(owner, { name: 'Bebidas', icon: 'beverages' })
    const dairy = await createCategory(owner, {
      name: 'Lácteos',
      icon: 'dairy',
    })
    const milk = await product(owner, 'L-1', 'Lácteos')
    const taken = await errorOf(() =>
      updateCategory(owner, dairy.id, { name: 'BEBIDAS' }),
    )
    const icon = await errorOf(() =>
      updateCategory(owner, dairy.id, { icon: 'rocket' }),
    )
    const missing = await errorOf(() =>
      updateCategory(owner, crypto.randomUUID(), { name: 'x' }),
    )
    expect([taken.code, icon.code, missing.code]).toEqual([
      'conflict',
      'invalid',
      'not_found',
    ])
    expect(await categoryOf(milk.id)).toBe('Lácteos')
    expect(await summary(owner)).toEqual([
      ['Bebidas', 'beverages', 0],
      ['Lácteos', 'dairy', 1],
    ])
  })
})

describe('deleteCategory', () => {
  test('refuses a category in use and leaves the data unchanged', async () => {
    const { owner } = await setupActors()
    const dairy = await createCategory(owner, {
      name: 'Lácteos',
      icon: 'dairy',
    })
    const milk = await product(owner, 'L-1', 'Lácteos')
    const error = await errorOf(() => deleteCategory(owner, dairy.id))
    expect([error.code, error.message]).toEqual([
      'conflict',
      'No puedes eliminar una categoría que usan productos.',
    ])
    expect(await categoryOf(milk.id)).toBe('Lácteos')
    expect(await summary(owner)).toEqual([['Lácteos', 'dairy', 1]])
  })

  test('removes an unused category', async () => {
    const { owner } = await setupActors()
    const dairy = await createCategory(owner, {
      name: 'Lácteos',
      icon: 'dairy',
    })
    await deleteCategory(owner, dairy.id)
    expect(await summary(owner)).toEqual([])
  })
})

describe('moveCategory', () => {
  test('swaps with the neighbour and does nothing past the ends', async () => {
    const { owner } = await setupActors()
    const a = await createCategory(owner, { name: 'A', icon: 'other' })
    await createCategory(owner, { name: 'B', icon: 'other' })
    const c = await createCategory(owner, { name: 'C', icon: 'other' })
    const names = async () => (await listCategories(owner)).map((x) => x.name)
    await moveCategory(owner, c.id, 'up')
    expect(await names()).toEqual(['A', 'C', 'B'])
    await moveCategory(owner, a.id, 'down')
    expect(await names()).toEqual(['C', 'A', 'B'])
    await moveCategory(owner, c.id, 'up')
    expect(await names()).toEqual(['C', 'A', 'B'])
  })
})

describe('permissions', () => {
  test('a warehouse manager may create, edit, reorder and delete', async () => {
    const fx = await setupInventory()
    const one = await createCategory(fx.staffA, { name: 'A', icon: 'other' })
    await createCategory(fx.staffA, { name: 'B', icon: 'other' })
    await updateCategory(fx.staffA, one.id, { icon: 'dairy' })
    await moveCategory(fx.staffA, one.id, 'down')
    await deleteCategory(fx.staffA, one.id)
    expect(await summary(fx.staffA)).toEqual([['B', 'other', 0]])
  })

  test('unassigned staff, riders and customers are refused', async () => {
    const { owner, staff } = await setupActors()
    const dairy = await createCategory(owner, {
      name: 'Lácteos',
      icon: 'dairy',
    })
    const outsiders: Array<Actor> = [
      staff,
      { userId: 'r', role: 'rider', assignments: new Map() },
      { userId: 'c', role: 'customer', assignments: new Map() },
    ]
    for (const actor of outsiders) {
      for (const run of [
        () => createCategory(actor, { name: 'X', icon: 'other' }),
        () => updateCategory(actor, dairy.id, { name: 'X' }),
        () => moveCategory(actor, dairy.id, 'up'),
        () => deleteCategory(actor, dairy.id),
      ]) {
        expect((await errorOf(run)).code).toBe('forbidden')
      }
    }
    expect(await summary(owner)).toEqual([['Lácteos', 'dairy', 0]])
  })
})

describe('product category rules', () => {
  test('requireCategory returns the managed spelling and refuses unknown names', async () => {
    const { owner } = await setupActors()
    await createCategory(owner, { name: 'Lácteos', icon: 'dairy' })
    expect(await requireCategory(' lácteos ')).toBe('Lácteos')
    for (const name of ['Botanas', '  ']) {
      const error = await errorOf(() => requireCategory(name))
      expect([error.code, error.message]).toEqual([
        'invalid',
        'Elige una categoría de la lista.',
      ])
    }
  })

  test('an edit keeps the current category even if unmanaged, but a new one must be managed', async () => {
    const { owner } = await setupActors()
    const milk = await product(owner, 'L-1', 'Antigua')
    expect(await requireCategoryChange(milk.id, 'Antigua')).toBe('Antigua')
    expect(await requireCategoryChange(milk.id, undefined)).toBeUndefined()
    const error = await errorOf(() => requireCategoryChange(milk.id, 'Nueva'))
    expect(error.code).toBe('invalid')
  })
})
