import { SearchIcon, XIcon } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'

import { LateEnter } from '#/components/layout/late-enter'
import { BrandNav } from '#/modules/store/components/brand-nav'
import {
  Facet,
  HideSoldOutToggle,
} from '#/modules/store/components/catalog-filters'
import { ProductCard } from '#/modules/store/components/product-card'
import {
  brandTabs,
  categoriesOf,
  filterProducts,
  hideSoldOut,
  inStockFirst,
} from '#/modules/store/lib/catalog-filter'
import type { CartLine } from '#/modules/store/lib/cart'
import type { StoreProduct } from '#/modules/store/services/storefront'

type CatalogPageProps = {
  catalog: Array<StoreProduct>
  warehouseName: string
  query: string
  brand: string | undefined
  category: string | undefined
  lines: Array<CartLine>
  onQueryChange: (query: string) => void
  onBrandChange: (brand: string | undefined) => void
  onCategoryChange: (category: string | undefined) => void
  onSet: (presentationId: string, quantity: number) => void
}

export function CatalogPage({
  catalog,
  warehouseName,
  query,
  brand,
  category,
  lines,
  onQueryChange,
  onBrandChange,
  onCategoryChange,
  onSet,
}: CatalogPageProps) {
  const tabs = useMemo(() => brandTabs(catalog), [catalog])
  const categories = useMemo(() => categoriesOf(catalog), [catalog])
  const categoryOptions = useMemo(
    () =>
      categories.map((name) => ({
        value: name,
        label: name,
        count: catalog.filter((product) => product.category === name).length,
      })),
    [catalog, categories],
  )
  const [hideOut, setHideOut] = useState(false)
  const deferredQuery = useDeferredValue(query)
  const visible = useMemo(() => {
    const found = inStockFirst(
      filterProducts(catalog, deferredQuery, { brand, category }),
    )
    return hideOut ? hideSoldOut(found) : found
  }, [catalog, deferredQuery, brand, category, hideOut])
  const filtered = Boolean(query || brand || category || hideOut)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[232px_minmax(0,1fr)] lg:items-start lg:gap-8">
      <aside
        aria-label="Filtros"
        className="grid gap-3 lg:sticky lg:top-[76px] lg:gap-6 lg:self-start"
      >
        <BrandNav
          tabs={tabs}
          total={catalog.length}
          value={brand}
          onChange={onBrandChange}
        />
        {categories.length > 1 ? (
          <Facet
            title="Categoría"
            options={categoryOptions}
            total={catalog.length}
            value={category}
            onChange={onCategoryChange}
          />
        ) : null}
        <HideSoldOutToggle
          checked={hideOut}
          onChange={setHideOut}
          className="hidden border-t border-st-line pt-2 lg:flex"
        />
      </aside>

      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4">
          <div className="relative">
            <SearchIcon
              aria-hidden
              strokeWidth={2}
              className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-st-muted"
            />
            <input
              type="search"
              aria-label="Buscar productos"
              placeholder="Buscar producto o marca"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              className="st-field pr-12 pl-11 text-[16px] lg:min-h-12 [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                aria-label="Borrar búsqueda"
                onClick={() => onQueryChange('')}
                className="absolute top-1/2 right-0.5 grid size-11 -translate-y-1/2 place-items-center"
              >
                <XIcon className="size-5" strokeWidth={2} aria-hidden />
              </button>
            ) : null}
          </div>
          <div className="flex items-center justify-between gap-4">
            <p
              className="text-[14px] font-medium whitespace-nowrap text-st-ink-soft"
              aria-live="polite"
            >
              {visible.length === 1
                ? '1 producto'
                : `${visible.length} productos`}
            </p>
            <HideSoldOutToggle
              checked={hideOut}
              onChange={setHideOut}
              className="lg:hidden"
            />
          </div>
        </div>

        {visible.length ? (
          <div
            data-stagger
            className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] sm:gap-4"
          >
            {visible.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                lines={lines}
                onSet={onSet}
              />
            ))}
          </div>
        ) : (
          <LateEnter className="rounded-2xl border border-st-line bg-st-card p-8 text-center">
            <p className="text-lg font-semibold">
              {catalog.length && filtered
                ? 'Sin productos con ese filtro'
                : `${warehouseName} aún no tiene productos en la tienda`}
            </p>
            <p className="mt-1 text-sm text-st-muted">
              {catalog.length && filtered
                ? 'Prueba con otra palabra o quita los filtros.'
                : 'Prueba con otro almacén o vuelve más tarde.'}
            </p>
          </LateEnter>
        )}
      </div>
    </div>
  )
}
