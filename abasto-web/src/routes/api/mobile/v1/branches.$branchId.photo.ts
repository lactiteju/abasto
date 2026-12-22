import { createFileRoute } from '@tanstack/react-router'
import { preflight } from '#/modules/store/server/mobile-api'
import { postBranchPhoto } from '#/modules/store/server/mobile-endpoints'

export const Route = createFileRoute('/api/mobile/v1/branches/$branchId/photo')(
  {
    server: {
      handlers: {
        POST: ({ request, params }) =>
          postBranchPhoto(request, params.branchId),
        OPTIONS: ({ request }) => preflight(request),
      },
    },
  },
)
