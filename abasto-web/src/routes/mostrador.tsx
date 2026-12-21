import { createFileRoute } from '@tanstack/react-router'

import { unwrap } from '#/lib/boundary'
import { CounterPage } from '#/modules/counter/components/counter-page'
import { counterDeliveriesFn } from '#/modules/deliveries/server/deliveries'
import { incidentsFn } from '#/modules/incidents/server/incidents'
import { counterOverviewFn } from '#/modules/counter/server/counter'

type CounterSearch = {
  /** Optional warehouse id. */
  almacen?: string
}

export const Route = createFileRoute('/mostrador')({
  validateSearch: (search: Record<string, unknown>): CounterSearch => ({
    ...(typeof search.almacen === 'string' && search.almacen !== ''
      ? { almacen: search.almacen }
      : {}),
  }),
  loaderDeps: ({ search }) => ({ almacen: search.almacen }),
  loader: async ({ deps }) => {
    const overview = unwrap(
      await counterOverviewFn({ data: { warehouseId: deps.almacen } }),
    )
    // Incidents are an extra: never let them break the counter.
    const incidents = overview.selectedId
      ? await incidentsFn({ data: { warehouseId: overview.selectedId } })
          .then((result) => (result.ok ? result.data : []))
          .catch(() => [])
      : []
    // Deliveries too; null while the flag is off.
    const deliveries = overview.selectedId
      ? await counterDeliveriesFn({ data: { warehouseId: overview.selectedId } })
          .then((result) => (result.ok ? result.data : null))
          .catch(() => null)
      : null
    return { overview, incidents, deliveries }
  },
  component: CounterRoute,
})

function CounterRoute() {
  const { overview, incidents, deliveries } = Route.useLoaderData()
  return (
    <CounterPage
      // A different warehouse starts with fresh filters.
      key={overview.selectedId ?? 'none'}
      overview={overview}
      incidents={incidents}
      deliveries={deliveries}
    />
  )
}
