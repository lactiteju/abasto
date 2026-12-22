import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import {
  getBranches,
  postBranch,
} from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/branches')({
  server: {
    handlers: {
      GET: ({ request }) => getBranches(request),
      POST: ({ request }) => postBranch(request),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
