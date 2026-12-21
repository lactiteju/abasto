import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getRiderTodayEndpoint } from '#/modules/riders/server/rider-endpoints'

export const Route = createFileRoute('/api/mobile/v1/rider/today')({
  server: {
    handlers: {
      GET: ({ request }) => getRiderTodayEndpoint(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
