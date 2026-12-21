import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getRiderLoadEndpoint } from '#/modules/riders/server/rider-endpoints'

export const Route = createFileRoute('/api/mobile/v1/rider/load')({
  server: {
    handlers: {
      GET: ({ request }) => getRiderLoadEndpoint(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
