import { createFileRoute } from '@tanstack/react-router'

import { unwrap } from '#/lib/boundary'
import { RepartosPage } from '#/modules/riders/components/repartos-page'
import type { RepartosView } from '#/modules/riders/components/repartos-page'
import { ridersOverviewFn } from '#/modules/riders/server/riders'

type RepartosSearch = {
  /** Optional warehouse id. */
  almacen?: string
  /** `rutas` opens the Rutas tab; absent = Repartos. */
  vista?: 'rutas'
  /** Route open in the Rutas tab (only with `vista=rutas`). */
  ruta?: string
}

const text = (value: unknown) =>
  typeof value === 'string' && value !== '' ? value : undefined

export const Route = createFileRoute('/repartos')({
  validateSearch: (search: Record<string, unknown>): RepartosSearch => {
    const almacen = text(search.almacen)
    const rutas = search.vista === 'rutas'
    const ruta = rutas ? text(search.ruta) : undefined
    return {
      ...(almacen ? { almacen } : {}),
      ...(rutas ? { vista: 'rutas' as const } : {}),
      ...(ruta ? { ruta } : {}),
    }
  },
  loaderDeps: ({ search }) => ({ almacen: search.almacen }),
  loader: async ({ deps }) =>
    unwrap(await ridersOverviewFn({ data: { warehouseId: deps.almacen } })),
  component: RepartosRoute,
})

function RepartosRoute() {
  const overview = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const view: RepartosView = search.vista === 'rutas' ? 'rutas' : 'repartos'
  return (
    <RepartosPage
      // A different warehouse starts with fresh dialogs.
      key={overview.selectedId ?? 'none'}
      overview={overview}
      view={view}
      routeId={search.ruta}
      onViewChange={(next) =>
        void navigate({
          search: (prev) => ({
            ...(prev.almacen ? { almacen: prev.almacen } : {}),
            ...(next === 'rutas' ? { vista: 'rutas' as const } : {}),
          }),
        })
      }
      onRouteChange={(ruta) =>
        void navigate({
          search: (prev) => ({
            ...(prev.almacen ? { almacen: prev.almacen } : {}),
            vista: 'rutas' as const,
            ...(ruta ? { ruta } : {}),
          }),
        })
      }
    />
  )
}
