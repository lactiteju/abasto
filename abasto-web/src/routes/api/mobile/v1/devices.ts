import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { postDevice } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/devices')({
  server: {
    handlers: {
      POST: ({ request }) => postDevice(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
