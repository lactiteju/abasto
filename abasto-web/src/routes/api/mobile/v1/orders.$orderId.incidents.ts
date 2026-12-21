import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { postIncident } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute(
  '/api/mobile/v1/orders/$orderId/incidents',
)({
  server: {
    handlers: {
      POST: ({ request, params }) => postIncident(request, params.orderId),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
