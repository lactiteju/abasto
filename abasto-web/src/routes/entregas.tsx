import { createFileRoute } from '@tanstack/react-router'

import { unwrap } from '#/lib/boundary'
import { EntregasPage } from '#/modules/deliveries/components/entregas-page'
import { parsePlanDate } from '#/modules/deliveries/lib/plan-view'
import { entregasOverviewFn } from '#/modules/deliveries/server/entregas-overview'

type EntregasSearch = {
  /** Optional warehouse id. */
  almacen?: string
  /** Delivery day (YYYY-MM-DD); absent = the next delivery date. */
  fecha?: string
  /** Run (rider) open in the panel. */
  run?: string
  /** Open tab. */
  vista?: 'pedidos' | 'mapa'
}

const text = (value: unknown) =>
  typeof value === 'string' && value !== '' ? value : undefined

export const Route = createFileRoute('/entregas')({
  validateSearch: (search: Record<string, unknown>): EntregasSearch => {
    const almacen = text(search.almacen)
    const fecha = parsePlanDate(search.fecha)
    const run = text(search.run)
    const vista = search.vista === 'mapa' ? 'mapa' : undefined
    return {
      ...(almacen ? { almacen } : {}),
      ...(fecha ? { fecha } : {}),
      ...(run ? { run } : {}),
      ...(vista ? { vista } : {}),
    }
  },
  loaderDeps: ({ search }) => ({ almacen: search.almacen }),
  loader: async ({ deps }) =>
    unwrap(await entregasOverviewFn({ data: { warehouseId: deps.almacen } })),
  component: EntregasRoute,
})

function EntregasRoute() {
  const overview = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <EntregasPage
      // A different warehouse starts with fresh state.
      key={overview.selectedId ?? 'none'}
      overview={overview}
      date={search.fecha ?? overview.defaultDate}
      runId={search.run}
      view={search.vista ?? 'pedidos'}
      onViewChange={(vista) =>
        void navigate({
          search: (prev) => ({
            ...(prev.almacen ? { almacen: prev.almacen } : {}),
            ...(prev.fecha ? { fecha: prev.fecha } : {}),
            ...(vista === 'mapa' ? { vista } : {}),
          }),
        })
      }
      onDateChange={(fecha) =>
        void navigate({
          search: (prev) => ({
            ...(prev.almacen ? { almacen: prev.almacen } : {}),
            ...(prev.vista ? { vista: prev.vista } : {}),
            fecha,
          }),
        })
      }
      onRunChange={(run) =>
        void navigate({
          search: (prev) => ({
            ...(prev.almacen ? { almacen: prev.almacen } : {}),
            ...(prev.fecha ? { fecha: prev.fecha } : {}),
            ...(prev.vista ? { vista: prev.vista } : {}),
            ...(run ? { run } : {}),
          }),
        })
      }
    />
  )
}
