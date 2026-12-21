import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getBuyAgain } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/buy-again')({
  server: {
    handlers: {
      GET: ({ request }) => getBuyAgain(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
