import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getOrders, postOrder } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/orders')({
  server: {
    handlers: {
      GET: ({ request }) => getOrders(request),
      POST: ({ request }) => postOrder(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
