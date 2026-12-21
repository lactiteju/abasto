import { genericErrorMessage, unwrap } from '#/lib/boundary'
import type { Result } from '#/lib/boundary'
import type { CatalogProduct } from '#/modules/catalog/lib/catalog-types'

async function send(id: string, init: RequestInit): Promise<CatalogProduct> {
  const response = await fetch(
    `/api/products/${encodeURIComponent(id)}/image`,
    {
      credentials: 'same-origin',
      ...init,
    },
  )
  const result = (await response.json().catch(() => ({
    ok: false,
    code: 'unexpected',
    message: genericErrorMessage,
  }))) as Result<CatalogProduct>
  return unwrap(result)
}

/** Uploads or replaces the product photo; resolves to the updated product. */
export function uploadProductImage(id: string, file: File) {
  const body = new FormData()
  body.set('file', file)
  return send(id, { method: 'POST', body })
}

export function deleteProductImage(id: string) {
  return send(id, { method: 'DELETE' })
}
