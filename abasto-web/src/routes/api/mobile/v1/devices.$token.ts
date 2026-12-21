import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { deleteDevice } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/devices/$token')({
  server: {
    handlers: {
      DELETE: ({ request, params }) => deleteDevice(request, params.token),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
