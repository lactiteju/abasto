import { createFileRoute } from '@tanstack/react-router'
import { runBoundary } from '#/lib/boundary'
import { AppError } from '#/lib/errors'
import { requireActor } from '#/modules/access/services/access'
import {
  removeProductImage,
  setProductImage,
} from '#/modules/catalog/services/product-image'
import { maxImageBytes } from '#/lib/storage/image-rules'

const statusByCode = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  invalid: 400,
  rate_limited: 429,
  unexpected: 500,
} as const

/** Maps a boundary result to JSON; the body is `Result<Product>` like server functions. */
async function respond(run: () => Promise<unknown>) {
  const result = await runBoundary(run)
  return Response.json(result, {
    status: result.ok ? 200 : statusByCode[result.code],
    headers: { 'Cache-Control': 'no-store' },
  })
}

async function readFile(request: Request): Promise<Uint8Array> {
  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) {
    throw new AppError('invalid', 'Elige una imagen para subir.')
  }
  // Refuse before buffering anything absurd; exact limits live in validateImage.
  if (file.size > maxImageBytes + 1) {
    throw new AppError('invalid', 'La imagen debe pesar 5 MB o menos.')
  }
  return new Uint8Array(await file.arrayBuffer())
}

export const Route = createFileRoute('/api/products/$id/image')({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        respond(async () =>
          setProductImage(
            await requireActor(request.headers),
            params.id,
            await readFile(request),
          ),
        ),
      DELETE: ({ request, params }) =>
        respond(async () =>
          removeProductImage(await requireActor(request.headers), params.id),
        ),
    },
  },
})
