import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getRiderSalesEndpoint, postRiderSale } from '#/modules/riders/server/rider-endpoints'

export const Route = createFileRoute('/api/mobile/v1/rider/sales')({
  server: {
    handlers: {
      GET: ({ request }) => getRiderSalesEndpoint(request),
      POST: ({ request }) => postRiderSale(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
