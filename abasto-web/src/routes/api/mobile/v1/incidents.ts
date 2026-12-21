import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getIncidents } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/incidents')({
  server: {
    handlers: {
      GET: ({ request }) => getIncidents(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
