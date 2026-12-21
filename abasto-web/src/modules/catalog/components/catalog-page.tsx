import { PlusIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'

import { useMountedAfterHydration } from '#/components/layout/use-mounted-after-hydration'
import { PageHeading } from '#/components/page-heading'
import { SupplierSelect } from '#/components/supplier-select'
import { CatalogButton } from '#/modules/catalog/components/catalog-button'
import { CatalogCard } from '#/modules/catalog/components/catalog-card'
import { CatalogEmpty } from '#/modules/catalog/components/catalog-empty'
import { CatalogStatusFilter } from '#/modules/catalog/components/catalog-status-filter'
import type { CatalogStatus } from '#/modules/catalog/components/catalog-status-filter'
import { CatalogTable } from '#/modules/catalog/components/catalog-table'
import { CatalogToolbar } from '#/modules/catalog/components/catalog-toolbar'
import { CatalogViewToggle } from '#/modules/catalog/components/catalog-view-toggle'
import { CategoriesDialog } from '#/modules/catalog/forms/categories-dialog'
import { ProductFormDialog } from '#/modules/catalog/forms/product-form-dialog'
import { SuppliersDialog } from '#/modules/catalog/forms/suppliers-dialog'
import { useCatalogActions } from '#/modules/catalog/hooks/use-catalog'
import { useCatalogView } from '#/modules/catalog/hooks/use-catalog-view'
import { inventoryNote } from '#/modules/catalog/lib/catalog-view'
import { importReferenceProducts } from '#/modules/catalog/lib/catalog-import'
import {
  filterCatalog,
  publicationCounts,
  splitArchived,
} from '#/modules/catalog/lib/catalog-search'
import {
  netCostPerPieceOf,
  warehouseCostOf,
} from '#/modules/pricing/lib/product-costs'
import { CardPrices } from '#/modules/pricing/components/card-prices'
import { PriceHistorySheet } from '#/modules/pricing/components/price-history-sheet'
import { ProductPricesDialog } from '#/modules/pricing/forms/product-prices-dialog'
import { usePricingActions } from '#/modules/pricing/hooks/use-pricing'
import {
  joinProducts,
  pricesByProduct,
} from '#/modules/pricing/lib/price-table'
import { ImportCsvDialog } from '#/modules/product-import/components/import-csv-dialog'

import type {
  CatalogCategory,
  CatalogProduct,
  CatalogSupplier,
} from '#/modules/catalog/lib/catalog-types'
import type { PricingOverview } from '#/modules/pricing/lib/price-table'

type CatalogPageProps = {
  products: Array<CatalogProduct>
  suppliers: Array<CatalogSupplier>
  categories: Array<CatalogCategory>
  /** `catalog.manage`: owner only; managers and other staff browse. */
  canManage: boolean
  pricing: PricingOverview
}

/** Editor target: `{}` creates a product, `{ productId }` edits one. */
type Editor = { productId?: string } | undefined

type HistoryTarget = {
  warehouseId: string
  presentationId: string
  title: string
}

const headerButton =
  'min-h-[43px] flex-1 px-[13px] text-[13px] md:min-h-11 md:flex-none md:px-[17px] md:text-sm'

export function CatalogPage({
  products,
  suppliers,
  categories,
  canManage,
  pricing,
}: CatalogPageProps) {
  const actions = useCatalogActions()
  const pricingActions = usePricingActions(pricing.selectedId)
  const [view, setView] = useCatalogView()
  // The view block fades in when switched or mounted by navigation, never on server HTML.
  const lateMount = useMountedAfterHydration()
  const [firstView] = useState(view)
  const enterView = lateMount || view !== firstView
  const [query, setQuery] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [status, setStatus] = useState<CatalogStatus>('active')
  const [editor, setEditor] = useState<Editor>()
  const [suppliersOpen, setSuppliersOpen] = useState(false)
  const [categoriesOpen, setCategoriesOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [pricesId, setPricesId] = useState<string>()
  const [history, setHistory] = useState<HistoryTarget>()

  const editing = products.find(({ id }) => id === editor?.productId)
  const { active, archived } = splitArchived(products)
  const visible = filterCatalog(
    status === 'archived' ? archived : active,
    query,
    supplierId,
  )
  const { published, paused } = publicationCounts(active)
  const supplierNames = new Map(suppliers.map(({ id, name }) => [id, name]))

  const warehouse = pricing.warehouses.find(
    ({ id }) => id === pricing.selectedId,
  )
  const managed = pricing.warehouses.filter((option) => option.canManage)
  // Supplier cost is per warehouse: the owner and its managers read it, only the owner edits it.
  const canSeeCost = canManage || managed.length > 0
  // `categories.manage`: the owner or the manager of any warehouse.
  const canManageCategories = canManage || managed.length > 0
  const categoriesButton = (
    <CatalogButton
      className={headerButton}
      onClick={() => setCategoriesOpen(true)}
    >
      Categorías
    </CatalogButton>
  )
  const priceRows = useMemo(
    () => joinProducts(pricing.rows, products),
    [pricing.rows, products],
  )
  const priceGroups = useMemo(() => pricesByProduct(priceRows), [priceRows])
  const openPrices = pricesId ? priceGroups.get(pricesId) : undefined
  const openProduct = products.find(({ id }) => id === pricesId)

  return (
    <>
      <PageHeading
        title="Catálogo"
        description="Los productos que ofreces a tus clientes y su precio en cada almacén."
        actions={
          canManage ? (
            <>
              {categoriesButton}
              <CatalogButton
                className={headerButton}
                onClick={() => setSuppliersOpen(true)}
              >
                Proveedores
              </CatalogButton>
              <CatalogButton
                className={headerButton}
                onClick={() => setImportOpen(true)}
              >
                Importar CSV
              </CatalogButton>
              <CatalogButton
                tone="primary"
                className={`${headerButton} gap-0 md:gap-[9px]`}
                onClick={() => setEditor({})}
              >
                <PlusIcon className="size-[18px]" />
                Nuevo producto
              </CatalogButton>
            </>
          ) : canManageCategories ? (
            categoriesButton
          ) : undefined
        }
      />
      <CatalogToolbar
        query={query}
        onQueryChange={setQuery}
        published={published}
        paused={paused}
      >
        <SupplierSelect
          suppliers={suppliers}
          value={supplierId}
          onChange={setSupplierId}
        />
        <CatalogViewToggle value={view} onChange={setView} />
        {(archived.length > 0 || status === 'archived') && (
          <CatalogStatusFilter
            value={status}
            archivedCount={archived.length}
            onChange={setStatus}
          />
        )}
      </CatalogToolbar>
      <p className="mb-3.5 text-xs leading-[1.5] text-[#9f8f94]">
        {warehouse
          ? 'Es una referencia: cada lote puede venderse más caro al darle entrada. '
          : ''}
        {inventoryNote(active)}
      </p>
      {/* Switching the view remounts the block: the new one fades in. */}
      <div key={view} data-late-enter={enterView ? 'fade' : undefined}>
        {view === 'table' ? (
          <CatalogTable
            products={visible}
            groups={priceGroups}
            supplierNames={supplierNames}
            showPrices={Boolean(warehouse)}
            costOf={
              canSeeCost
                ? (product) =>
                    netCostPerPieceOf(
                      warehouseCostOf(pricing.costs, product.id),
                    )
                : undefined
            }
            canManage={canManage}
            onPrices={canManage ? setPricesId : undefined}
            onEdit={(productId) => setEditor({ productId })}
            onRestore={(productId) => void actions.restoreProduct(productId)}
          />
        ) : (
          <div
            data-stagger
            className="grid grid-cols-2 gap-2.5 phone:gap-3.5 md:gap-4 tablet:grid-cols-3 wide:gap-5"
          >
            {visible.map((product) => (
              // The wrapper carries the entrance (data-stagger); the card keeps its hover lift.
              <div key={product.id}>
                <CatalogCard
                  product={product}
                  canManage={canManage}
                  supplierName={
                    product.supplierId
                      ? supplierNames.get(product.supplierId)
                      : undefined
                  }
                  prices={
                    warehouse ? (
                      <CardPrices
                        group={priceGroups.get(product.id)}
                        warehouseName={warehouse.name}
                        netCostPerPiece={
                          canSeeCost
                            ? netCostPerPieceOf(
                                warehouseCostOf(pricing.costs, product.id),
                              )
                            : undefined
                        }
                        onSaveRoute={
                          warehouse.canEditPrices
                            ? pricingActions.savePrices
                            : undefined
                        }
                      />
                    ) : undefined
                  }
                  onPrices={
                    canManage &&
                    warehouse &&
                    priceGroups.get(product.id)?.rows.length
                      ? () => setPricesId(product.id)
                      : undefined
                  }
                  onEdit={() => setEditor({ productId: product.id })}
                  onRestore={() => void actions.restoreProduct(product.id)}
                />
              </div>
            ))}
          </div>
        )}
      </div>
      {visible.length === 0 && <CatalogEmpty />}
      {canManage && warehouse && openPrices && openProduct && (
        <ProductPricesDialog
          key={`${warehouse.id}:${openPrices.productId}`}
          product={openProduct}
          cost={warehouseCostOf(pricing.costs, openProduct.id)}
          group={openPrices}
          warehouseName={warehouse.name}
          canEdit={warehouse.canEditPrices}
          canEditCost={canManage}
          onSaveCost={(patch) =>
            actions.savePieceCost(openProduct.id, patch, warehouse.id)
          }
          onSavePrices={pricingActions.savePrices}
          onHistory={(row) => {
            setPricesId(undefined)
            setHistory({
              warehouseId: warehouse.id,
              presentationId: row.presentationId,
              title: `${row.productName} · ${row.presentationName}`,
            })
          }}
          onClose={() => setPricesId(undefined)}
        />
      )}
      {history && (
        <PriceHistorySheet
          target={history}
          onClose={() => setHistory(undefined)}
        />
      )}
      {canManage && editor && (
        <ProductFormDialog
          key={editor.productId ?? 'new'}
          product={editing}
          suppliers={suppliers}
          categories={categories}
          // Prices can only be saved in a warehouse the user manages.
          warehouseName={warehouse?.canManage ? warehouse.name : undefined}
          onArchive={
            editor.productId
              ? () => actions.archiveProduct(editor.productId!)
              : undefined
          }
          onSubmit={(draft, presentations) =>
            actions.saveProduct(
              editor.productId,
              draft,
              presentations,
              warehouse?.canManage ? warehouse.id : undefined,
            )
          }
          onClose={() => setEditor(undefined)}
        />
      )}
      {canManage && suppliersOpen && (
        <SuppliersDialog
          suppliers={suppliers}
          onSubmit={actions.saveSupplier}
          onClose={() => setSuppliersOpen(false)}
        />
      )}
      {canManageCategories && categoriesOpen && (
        <CategoriesDialog
          categories={categories}
          onSubmit={actions.saveCategory}
          onMove={actions.moveCategory}
          onDelete={actions.deleteCategory}
          onClose={() => setCategoriesOpen(false)}
        />
      )}
      {canManage && (
        <ImportCsvDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          modes={['catalog']}
          products={importReferenceProducts(products)}
          warehouseName={warehouse?.name}
          categories={categories.map(({ name }) => name)}
          onApply={(result) => {
            if (result.mode !== 'catalog') return
            if (!warehouse) {
              toast.error('Crea un almacén antes de importar productos.')
              return
            }
            void actions.importProducts(warehouse, result.products)
          }}
        />
      )}
    </>
  )
}
