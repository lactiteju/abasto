import type {
  Presentation,
  Product,
} from '#/modules/catalog/services/product-reads'
import type { Category } from '#/modules/catalog/services/categories'
import type { Supplier } from '#/modules/catalog/services/suppliers'

/** Catalog entry as the server returns it: product plus its presentations. */
export type CatalogProduct = Product
export type CatalogPresentation = Presentation
export type CatalogSupplier = Supplier
export type CatalogCategory = Category

/** Form state of the product dialog; every input stays as typed text. */
export type ProductDraft = {
  name: string
  brand: string
  sku: string
  /** Barcode of the first (base-unit) presentation; only used when creating. */
  barcode: string
  description: string
  /** Photo URL as typed; blank means no photo. */
  imageUrl: string
  unit: string
  category: string
  /** Supplier id; empty means no supplier. */
  supplierId: string
  published: boolean
  /** The supplier's own code for the product. */
  supplierCode: string
  /**
   * Cost amounts as typed (pesos per piece, up to 4 decimals; blank means
   * zero). The product form no longer edits them; they feed the shared
   * cost validation used by the Prices dialog.
   */
  listPrice: string
  fixedDiscount: string
  promotion: string
  /** Pago a ruta por caja as typed (pesos, up to 2 decimals; blank means zero). */
  routePay: string
}

/** Editable row of the presentations dialog. */
export type PresentationDraft = {
  /** Stable key for the UI; equals `id` for stored rows. */
  key: string
  /** Present only for rows that already exist on the server. */
  id?: string
  name: string
  factor: number
  barcode: string
  /** Sale price (pesos) as typed; only used when creating the product. */
  price: string
  active: boolean
}

/** Form state of the supplier dialog. */
export type SupplierDraft = {
  name: string
  contact: string
  phone: string
  notes: string
  /** Folio key; empty on a new supplier means "use the default". */
  folioPrefix: string
  active: boolean
}
