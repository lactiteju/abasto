import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { postRegistration } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/registrations')({
  server: {
    handlers: {
      POST: ({ request }) => postRegistration(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
