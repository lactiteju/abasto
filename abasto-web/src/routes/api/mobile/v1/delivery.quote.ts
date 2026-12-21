import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { postDeliveryQuote } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/delivery/quote')({
  server: {
    handlers: {
      POST: ({ request }) => postDeliveryQuote(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
