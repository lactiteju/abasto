import { createFileRoute } from '@tanstack/react-router'

import { unwrap } from '#/lib/boundary'
import { CatalogPage } from '#/modules/catalog/components/catalog-page'
import {
  listCatalogProductsFn,
  listCategoriesFn,
  listSuppliersFn,
} from '#/modules/catalog/server/catalog'
import { pricingOverviewFn } from '#/modules/pricing/server/pricing'

export const Route = createFileRoute('/catalogo')({
  validateSearch: (search: Record<string, unknown>): { almacen?: string } =>
    typeof search.almacen === 'string' ? { almacen: search.almacen } : {},
  loaderDeps: ({ search }) => ({ almacen: search.almacen }),
  loader: async ({ deps }) => {
    const [products, suppliers, categories, pricing] = await Promise.all([
      listCatalogProductsFn(),
      listSuppliersFn(),
      listCategoriesFn(),
      pricingOverviewFn({ data: { warehouseId: deps.almacen } }),
    ])
    return {
      products: unwrap(products),
      suppliers: unwrap(suppliers),
      categories: unwrap(categories),
      pricing: unwrap(pricing),
    }
  },
  component: function Catalog() {
    const { products, suppliers, categories, pricing } = Route.useLoaderData()
    const { user } = Route.useRouteContext()
    return (
      <CatalogPage
        products={products}
        suppliers={suppliers}
        categories={categories}
        canManage={user?.role === 'owner'}
        pricing={pricing}
      />
    )
  },
})
