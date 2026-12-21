import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getRiderMe } from '#/modules/riders/server/rider-endpoints'

export const Route = createFileRoute('/api/mobile/v1/rider/me')({
  server: {
    handlers: {
      GET: ({ request }) => getRiderMe(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
