import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { postRiderLocation } from '#/modules/riders/server/rider-endpoints'

export const Route = createFileRoute('/api/mobile/v1/rider/location')({
  server: {
    handlers: {
      POST: ({ request }) => postRiderLocation(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
