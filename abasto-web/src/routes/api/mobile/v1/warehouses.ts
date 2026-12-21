import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getWarehouses } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/warehouses')({
  server: {
    handlers: {
      GET: ({ request }) => getWarehouses(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
