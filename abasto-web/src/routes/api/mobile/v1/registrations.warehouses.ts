import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getRegistrationWarehouses } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/registrations/warehouses')(
  {
    server: {
      handlers: {
        GET: ({ request }) => getRegistrationWarehouses(request),
        OPTIONS: ({ request }) => preflight(request),
      },
    },
  },
)
