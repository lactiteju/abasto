import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getMe } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/me')({
  server: {
    handlers: {
      GET: ({ request }) => getMe(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
