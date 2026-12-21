import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { getCategories } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/categories')({
  server: {
    handlers: {
      GET: ({ request }) => getCategories(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
