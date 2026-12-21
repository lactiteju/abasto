import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getCatalog } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/catalog')({
  server: {
    handlers: {
      GET: ({ request }) => getCatalog(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
