import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getRegistration } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute(
  '/api/mobile/v1/registrations/$registrationId',
)({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getRegistration(request, params.registrationId),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
