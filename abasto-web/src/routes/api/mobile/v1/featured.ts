import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getFeatured } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/featured')({
  server: {
    handlers: {
      GET: ({ request }) => getFeatured(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
