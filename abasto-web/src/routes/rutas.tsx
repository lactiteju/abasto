import { createFileRoute } from '@tanstack/react-router'

import { unwrap } from '#/lib/boundary'
import { entregasOverviewFn } from '#/modules/deliveries/server/entregas-overview'
import { RutasPage } from '#/modules/outings/components/rutas-page'
import { parseRutasSearch } from '#/modules/outings/lib/outing-links'
import { ridersOverviewFn } from '#/modules/riders/server/riders'

export const Route = createFileRoute('/rutas')({
  validateSearch: parseRutasSearch,
  loaderDeps: ({ search }) => ({ almacen: search.almacen }),
  loader: async ({ deps }) => {
    const data = { warehouseId: deps.almacen }
    const [riders, entregas] = await Promise.all([
      ridersOverviewFn({ data }),
      entregasOverviewFn({ data }),
    ])
    return { riders: unwrap(riders), entregas: unwrap(entregas) }
  },
  component: RutasRoute,
})

function RutasRoute() {
  const { riders, entregas } = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <RutasPage
      // A different warehouse starts with fresh dialogs.
      key={riders.selectedId ?? 'none'}
      riders={riders}
      entregas={entregas}
      search={search}
      onSearch={(next) => void navigate({ search: next })}
    />
  )
}
