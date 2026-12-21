import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { postRiderPointVisit } from '#/modules/riders/server/rider-endpoints'

export const Route = createFileRoute(
  '/api/mobile/v1/rider/points/$pointId/visit',
)({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        postRiderPointVisit(request, params.pointId),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
