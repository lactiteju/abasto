import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import {
  deleteBranchEndpoint,
  postBranchUpdate,
} from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/branches/$branchId')({
  server: {
    handlers: {
      POST: ({ request, params }) => postBranchUpdate(request, params.branchId),
      DELETE: ({ request, params }) =>
        deleteBranchEndpoint(request, params.branchId),
      OPTIONS: ({ request }) => preflight(request),
    },
  },
})
