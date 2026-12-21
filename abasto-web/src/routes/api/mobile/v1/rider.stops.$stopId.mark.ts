import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { postRiderStopMark } from '#/modules/riders/server/rider-endpoints'

export const Route = createFileRoute('/api/mobile/v1/rider/stops/$stopId/mark')(
  {
    server: {
      handlers: {
        POST: ({ request, params }) =>
          postRiderStopMark(request, params.stopId),
        OPTIONS: ({ request }) => preflight(request),
      },
    },
  },
)
