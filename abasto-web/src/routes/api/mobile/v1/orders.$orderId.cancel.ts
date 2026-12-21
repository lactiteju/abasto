import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { postCancelOrder } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/orders/$orderId/cancel')({
  server: {
    handlers: {
      POST: ({ request, params }) => postCancelOrder(request, params.orderId),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
