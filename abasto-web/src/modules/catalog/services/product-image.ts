import { getObjectStorage } from '#/lib/storage/object-storage'
import type { ObjectStorage } from '#/lib/storage/object-storage'
import { validateImage } from '#/lib/storage/image-rules'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { getProduct, updateProduct } from '#/modules/catalog/services/products'
import type { Product } from '#/modules/catalog/services/product-reads'

/** Deleting the old object is cleanup: a failure must not undo the new photo. */
async function discardPrevious(
  storage: ObjectStorage,
  previousUrl: string | null | undefined,
) {
  const key = previousUrl ? storage.keyFromUrl(previousUrl) : null
  if (!key) return
  try {
    await storage.delete(key)
  } catch (error) {
    console.error('Could not delete the previous product photo', error)
  }
}

/** Uploads a photo, points `imageUrl` at it and removes the replaced one. */
export async function setProductImage(
  actor: Actor,
  id: string,
  bytes: Uint8Array,
  storage: ObjectStorage = getObjectStorage(),
): Promise<Product> {
  authorize(actor, 'catalog.manage')
  const kind = validateImage(bytes)
  const previous = await getProduct(actor, id)
  const key = `products/${id}/${crypto.randomUUID()}.${kind.extension}`
  await storage.put(key, bytes, kind.contentType)
  let updated: Product
  try {
    updated = await updateProduct(actor, id, {
      imageUrl: storage.publicUrl(key),
    })
  } catch (error) {
    await storage.delete(key).catch(() => undefined)
    throw error
  }
  await discardPrevious(storage, previous.imageUrl)
  return updated
}

/** Clears `imageUrl` and deletes the stored object when it is ours. */
export async function removeProductImage(
  actor: Actor,
  id: string,
  storage?: ObjectStorage,
): Promise<Product> {
  authorize(actor, 'catalog.manage')
  const previous = await getProduct(actor, id)
  const updated = await updateProduct(actor, id, { imageUrl: null })
  // A pasted external URL needs no storage; only our own objects are deleted.
  if (previous.imageUrl) {
    try {
      await discardPrevious(storage ?? getObjectStorage(), previous.imageUrl)
    } catch {
      // storage not configured: nothing of ours can be stored either
    }
  }
  return updated
}
