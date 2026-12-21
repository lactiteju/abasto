import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { postCartPreview } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/cart/preview')({
  server: {
    handlers: {
      POST: ({ request }) => postCartPreview(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
