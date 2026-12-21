import { createFileRoute } from '@tanstack/react-router'

import { unwrap } from '#/lib/boundary'
import { listCatalogProductsFn } from '#/modules/catalog/server/catalog'
import { CustomersPage } from '#/modules/customers/components/customers-page'
import { presentationOptions } from '#/modules/customers/lib/customer-labels'
import { registrationsFn } from '#/modules/registrations/server/registrations'
import { customersOverviewFn } from '#/modules/customers/server/customers'

type CustomersSearch = {
  /** Optional warehouse id. */
  almacen?: string
}

export const Route = createFileRoute('/clientes')({
  validateSearch: (search: Record<string, unknown>): CustomersSearch => ({
    ...(typeof search.almacen === 'string' && search.almacen !== ''
      ? { almacen: search.almacen }
      : {}),
  }),
  loaderDeps: ({ search }) => ({ almacen: search.almacen }),
  loader: async ({ deps }) => {
    const [overview, products] = await Promise.all([
      customersOverviewFn({ data: { warehouseId: deps.almacen } }),
      listCatalogProductsFn(),
    ])
    const resolved = unwrap(overview)
    // Requests are an extra: never let them break the page.
    const registrations = resolved.selectedId
      ? await registrationsFn({ data: { warehouseId: resolved.selectedId } })
          .then((result) => (result.ok ? result.data : []))
          .catch(() => [])
      : []
    return {
      registrations,
      overview: resolved,
      presentations: presentationOptions(unwrap(products)),
    }
  },
  component: CustomersRoute,
})

function CustomersRoute() {
  const { overview, presentations, registrations } = Route.useLoaderData()
  return (
    <CustomersPage
      // A different warehouse starts with fresh filters.
      key={overview.selectedId ?? 'none'}
      overview={overview}
      presentations={presentations}
      registrations={registrations}
    />
  )
}
