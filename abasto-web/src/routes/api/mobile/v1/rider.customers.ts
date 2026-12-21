import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getRiderCustomersEndpoint } from '#/modules/riders/server/rider-endpoints'

export const Route = createFileRoute('/api/mobile/v1/rider/customers')({
  server: {
    handlers: {
      GET: ({ request }) => getRiderCustomersEndpoint(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
