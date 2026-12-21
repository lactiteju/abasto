import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getConfig } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/config')({
  server: {
    handlers: {
      GET: ({ request }) => getConfig(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
