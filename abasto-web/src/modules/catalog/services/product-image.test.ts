import { beforeEach, describe, expect, test } from 'bun:test'
import { db } from '#/db'
import { resetDatabase } from '#/db/testing'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import {
  removeProductImage,
  setProductImage,
} from '#/modules/catalog/services/product-image'
import {
  createProduct,
  getProduct,
  updateProduct,
} from '#/modules/catalog/services/products'
import { errorOf, setupActors } from '#/modules/catalog/services/testing'

beforeEach(() => resetDatabase(db))

const base = 'https://media.test/bucket'
const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])

function memoryStorage() {
  const objects = new Map<string, string>()
  const storage: ObjectStorage = {
    async put(key, _body, contentType) {
      objects.set(key, contentType)
    },
    async delete(key) {
      objects.delete(key)
    },
    publicUrl: (key) => `${base}/${key}`,
    keyFromUrl: (url) =>
      url.startsWith(`${base}/`) ? url.slice(base.length + 1) : null,
  }
  return { storage, objects }
}

async function newProduct() {
  const { owner, staff } = await setupActors()
  const product = await createProduct(owner, {
    name: 'Leche',
    sku: 'LEC-1',
    category: 'Lácteos',
    unit: 'piezas',
    presentations: [{ name: 'Pieza', factor: 1 }],
    defaultIndex: 0,
  })
  return { owner, staff, product }
}

describe('product photo', () => {
  test('upload stores the object and sets imageUrl; replace deletes the old one', async () => {
    const { owner, product } = await newProduct()
    const { storage, objects } = memoryStorage()

    const first = await setProductImage(owner, product.id, png, storage)
    expect(first.imageUrl).toStartWith(`${base}/products/${product.id}/`)
    expect(first.imageUrl).toEndWith('.png')
    expect(objects.size).toBe(1)

    const second = await setProductImage(owner, product.id, png, storage)
    expect(second.imageUrl).not.toBe(first.imageUrl)
    expect(objects.size).toBe(1)
    expect((await getProduct(owner, product.id)).imageUrl).toBe(second.imageUrl)
  })

  test('remove clears imageUrl and deletes the object; foreign URLs are left alone', async () => {
    const { owner, product } = await newProduct()
    const { storage, objects } = memoryStorage()
    await setProductImage(owner, product.id, png, storage)
    const removed = await removeProductImage(owner, product.id, storage)
    expect(removed.imageUrl).toBeNull()
    expect(objects.size).toBe(0)
  })

  test('removing a pasted external URL needs no storage and deletes nothing', async () => {
    const { owner, product } = await newProduct()
    const { storage, objects } = memoryStorage()
    objects.set('keep', 'image/png')
    await updateProduct(owner, product.id, {
      imageUrl: 'https://example.com/a.png',
    })
    const removed = await removeProductImage(owner, product.id, storage)
    expect(removed.imageUrl).toBeNull()
    expect(objects.has('keep')).toBe(true)
  })

  test('rejects invalid files without touching storage or the product', async () => {
    const { owner, product } = await newProduct()
    const { storage, objects } = memoryStorage()
    const error = await errorOf(() =>
      setProductImage(
        owner,
        product.id,
        new TextEncoder().encode('hola'),
        storage,
      ),
    )
    expect(error.message).toBe('La imagen debe ser JPG, PNG o WebP.')
    expect(objects.size).toBe(0)
    expect((await getProduct(owner, product.id)).imageUrl).toBeNull()
  })

  test('staff without catalog permission cannot upload', async () => {
    const { staff, product } = await newProduct()
    const { storage, objects } = memoryStorage()
    const error = await errorOf(() =>
      setProductImage(staff, product.id, png, storage),
    )
    expect(error.message).toBe('No tienes permiso para esta acción.')
    expect(objects.size).toBe(0)
  })
})
