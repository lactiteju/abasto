import { createFileRoute } from '@tanstack/react-router'

import { unwrap } from '#/lib/boundary'
import { RepartidoresPage } from '#/modules/riders/components/repartidores-page'
import { riderDirectoryFn } from '#/modules/riders/server/rider-directory'

type RepartidoresSearch = {
  /** Optional warehouse id. */
  almacen?: string
}

export const Route = createFileRoute('/repartidores')({
  validateSearch: (search: Record<string, unknown>): RepartidoresSearch =>
    typeof search.almacen === 'string' && search.almacen !== ''
      ? { almacen: search.almacen }
      : {},
  loaderDeps: ({ search }) => ({ almacen: search.almacen }),
  loader: async ({ deps }) =>
    unwrap(await riderDirectoryFn({ data: { warehouseId: deps.almacen } })),
  component: RepartidoresRoute,
})

function RepartidoresRoute() {
  const directory = Route.useLoaderData()
  // A different warehouse starts with fresh dialogs.
  return (
    <RepartidoresPage
      key={directory.selectedId ?? 'none'}
      directory={directory}
    />
  )
}
