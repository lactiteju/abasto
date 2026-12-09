import { createFileRoute } from '@tanstack/react-router'

import { unwrap } from '#/lib/boundary'
import { listCatalogProductsFn } from '#/modules/catalog/server/catalog'
import { CustomersPage } from '#/modules/customers/components/customers-page'
import { presentationOptions } from '#/modules/customers/lib/customer-labels'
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
    return {
      overview: unwrap(overview),
      presentations: presentationOptions(unwrap(products)),
    }
  },
  component: CustomersRoute,
})

function CustomersRoute() {
  const { overview, presentations } = Route.useLoaderData()
  const navigate = Route.useNavigate()
  return (
    <CustomersPage
      // A different warehouse starts with fresh filters.
      key={overview.selectedId ?? 'none'}
      overview={overview}
      presentations={presentations}
      onSelectWarehouse={(almacen) =>
        void navigate({ search: (current) => ({ ...current, almacen }) })
      }
    />
  )
}
