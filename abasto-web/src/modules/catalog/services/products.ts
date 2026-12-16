import { eq } from 'drizzle-orm'
import { db } from '#/db'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { violatedUniqueIndex } from '#/modules/catalog/db/constraints'
import { products, suppliers } from '#/modules/catalog/db/schema'
import { maxTenThousandths } from '#/lib/utils/supplier-cost'
import { insertPrices, validatePrices } from '#/modules/pricing/services/prices'
import { requireWarehouse } from '#/modules/pricing/services/price-reads'
import {
  currentCost,
  insertCostInAllWarehouses,
  insertCosts,
} from '#/modules/pricing/services/product-costs'
import type { CostAmounts } from '#/modules/pricing/services/product-costs'
import {
  messages,
  validateSet,
  writeSet,
} from '#/modules/catalog/services/presentation-rules'
import type { PresentationSet } from '#/modules/catalog/services/presentation-rules'
import {
  loadProduct,
  loadProducts,
  productNotFound,
} from '#/modules/catalog/services/product-reads'
import type {
  Executor,
  Product,
} from '#/modules/catalog/services/product-reads'

export type ProductFields = {
  name: string
  sku: string
  category: string
  /** Base unit name; stock and presentation factors are in this unit. */
  unit: string
  brand?: string
  description?: string
  /** Absolute http(s) URL of the product photo; blank or null removes it. */
  imageUrl?: string | null
  supplierId?: string | null
  published?: boolean
  /** The supplier's own code for the product. */
  supplierCode?: string
  /** Supplier amounts per piece, in ten-thousandths of a peso. */
  listPricePerPiece?: number
  fixedDiscountPerPiece?: number
  promotionPerPiece?: number
  /** Pay to a delivery rider per box sold on a route, in cents; owner-only. */
  routePayCents?: number
}
export type ProductInput = ProductFields & PresentationSet
/** Sale price of the default presentation in one warehouse, saved with the product. */
export type InitialPrice = { warehouseId: string; priceCents: number }
/**
 * Sale prices in one warehouse, saved with the product: `cents[i]` belongs to
 * `presentations[i]`, and null leaves that presentation without a price.
 */
export type InitialPrices = {
  warehouseId: string
  cents: Array<number | null>
}
export type NewProductInput = ProductInput & {
  price?: InitialPrice
  prices?: InitialPrices
}
export type ProductPatch = Partial<ProductFields>

/** Splits the supplier amounts (kept per warehouse) from the product's own columns. */
function splitAmounts(values: ProductPatch) {
  const {
    listPricePerPiece,
    fixedDiscountPerPiece,
    promotionPerPiece,
    ...own
  } = values
  const typed = [listPricePerPiece, fixedDiscountPerPiece, promotionPerPiece]
  return {
    own,
    touched: typed.some((amount) => amount !== undefined),
    amounts: { listPricePerPiece, fixedDiscountPerPiece, promotionPerPiece },
  }
}

const needsWarehouse = () =>
  new AppError('invalid', 'Indica el almacén del costo del proveedor.')

const required = () =>
  new AppError(
    'invalid',
    'Completa nombre, SKU, presentación, unidad y categoría.',
  )

const amountKeys = [
  'listPricePerPiece',
  'fixedDiscountPerPiece',
  'promotionPerPiece',
] as const

const badAmount = () =>
  new AppError(
    'invalid',
    'Los montos del proveedor deben ser enteros en diezmilésimas, de cero o más.',
  )

/** Largest value of a Postgres `integer`. */
const MAX_INT4 = 2_147_483_647

const badRoutePay = () =>
  new AppError(
    'invalid',
    'El pago a ruta debe ser un monto en centavos entero, de cero o más.',
  )

const aboveListPrice = () =>
  new AppError(
    'invalid',
    'El descuento y la promoción no pueden superar el costo por pieza.',
  )

/** Discount plus promotion may not exceed the list price (all in ten-thousandths). */
function requireNetCost(amounts: {
  listPricePerPiece: number
  fixedDiscountPerPiece: number
  promotionPerPiece: number
}) {
  if (
    amounts.fixedDiscountPerPiece + amounts.promotionPerPiece >
    amounts.listPricePerPiece
  ) {
    throw aboveListPrice()
  }
}

const requiredKeys = ['name', 'sku', 'unit', 'category'] as const

/** Blank means no photo; anything else must be an absolute http(s) URL. */
function cleanedImageUrl(value: string | null): string | null {
  const trimmed = value?.trim() ?? ''
  if (!trimmed) return null
  if (URL.canParse(trimmed)) {
    const { protocol } = new URL(trimmed)
    if (protocol === 'http:' || protocol === 'https:') return trimmed
  }
  throw new AppError(
    'invalid',
    'La imagen debe ser una URL que empiece con http:// o https://.',
  )
}

function cleaned(input: ProductPatch): ProductPatch {
  const values: ProductPatch = {}
  for (const key of requiredKeys) {
    const value = input[key]?.trim()
    if (value === '') throw required()
    if (value !== undefined) values[key] = value
  }
  if (input.brand !== undefined) values.brand = input.brand.trim()
  if (input.description !== undefined) {
    values.description = input.description.trim()
  }
  if (input.imageUrl !== undefined) {
    values.imageUrl = cleanedImageUrl(input.imageUrl)
  }
  if (input.supplierId !== undefined) values.supplierId = input.supplierId
  if (input.supplierCode !== undefined) {
    values.supplierCode = input.supplierCode.trim()
  }
  for (const key of amountKeys) {
    const amount = input[key]
    if (amount === undefined) continue
    if (
      !Number.isSafeInteger(amount) ||
      amount < 0 ||
      amount > maxTenThousandths
    ) {
      throw badAmount()
    }
    values[key] = amount
  }
  if (input.routePayCents !== undefined) {
    if (
      !Number.isSafeInteger(input.routePayCents) ||
      input.routePayCents < 0 ||
      input.routePayCents > MAX_INT4
    ) {
      throw badRoutePay()
    }
    values.routePayCents = input.routePayCents
  }
  if (input.published !== undefined) values.published = input.published
  return values
}

async function requireSupplier(tx: Executor, supplierId?: string | null) {
  if (!supplierId) return
  const found = await tx
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(eq(suppliers.id, supplierId))
  if (!found.length)
    throw new AppError('not_found', 'No encontramos ese proveedor.')
}

/** Maps the catalog's unique indexes to the user-facing conflicts. */
export function mapConflict(error: unknown): unknown {
  const index = violatedUniqueIndex(error)
  if (index === 'products_sku_unique') {
    return new AppError('conflict', 'El SKU ya existe.')
  }
  if (index === 'presentations_barcode_unique') {
    return new AppError('conflict', 'El código de barras ya existe.')
  }
  return error
}

/**
 * Validates and inserts a product with its presentations inside the caller's
 * transaction, so callers can write related rows atomically. No permission
 * check: callers authorize first.
 */
export async function insertProduct(
  tx: Executor,
  input: ProductInput,
  actor?: Actor,
): Promise<Product> {
  return (await insertProductRows(tx, input, actor)).product
}

/** `insertProduct` that also reports the presentation ids in input order. */
async function insertProductRows(
  tx: Executor,
  input: ProductInput,
  actor?: Actor,
) {
  const { presentations: rawRows, defaultIndex, ...fields } = input
  const values = cleaned(fields) as ProductFields
  if (!rawRows.length || requiredKeys.some((key) => !values[key])) {
    throw required()
  }
  const rows = validateSet(
    { presentations: rawRows, defaultIndex },
    new Map(),
    'El código de barras ya existe.',
  )
  const amounts = {
    listPricePerPiece: values.listPricePerPiece ?? 0,
    fixedDiscountPerPiece: values.fixedDiscountPerPiece ?? 0,
    promotionPerPiece: values.promotionPerPiece ?? 0,
  }
  requireNetCost(amounts)
  await requireSupplier(tx, values.supplierId)
  const { own } = splitAmounts(values)
  const [created] = await tx
    .insert(products)
    .values(own as typeof products.$inferInsert)
    .returning()
  // The cost starts equal in every warehouse and diverges from there.
  // Without an actor (CSV import, no cost typed) no row is written: zero is the default.
  if (actor) {
    await insertCostInAllWarehouses(tx, actor, created.id, amounts, 'manual')
  }
  const presentationIds = await writeSet(tx, created.id, rows, defaultIndex)
  return { product: await loadProduct(tx, created.id), presentationIds }
}

export async function createProduct(
  actor: Actor,
  input: NewProductInput,
): Promise<Product> {
  authorize(actor, 'catalog.manage')
  const { price, prices, ...productFields } = input
  const warehouseId = prices?.warehouseId ?? price?.warehouseId
  // Position in `presentations` of every price to save; `price` is the default's.
  const wanted = prices
    ? prices.cents.flatMap((priceCents, index) =>
        priceCents === null ? [] : [{ index, priceCents }],
      )
    : price
      ? [{ index: productFields.defaultIndex, priceCents: price.priceCents }]
      : []
  if (warehouseId) authorize(actor, 'warehouse.manage', warehouseId)
  try {
    return await db.transaction(async (tx) => {
      // Validate the prices before writing anything; the whole creation is one
      // transaction, so a later failure also leaves no product or cost behind.
      if (prices && prices.cents.length > productFields.presentations.length) {
        throw new AppError('invalid', messages.rows)
      }
      if (wanted.length) {
        validatePrices(
          wanted.map(({ index, priceCents }) => ({
            presentationId: String(index),
            priceCents,
          })),
        )
      }
      const { product, presentationIds } = await insertProductRows(
        tx,
        productFields,
        actor,
      )
      if (warehouseId && wanted.length) {
        await requireWarehouse(tx, warehouseId)
        await insertPrices(
          tx,
          actor,
          wanted.map(({ index, priceCents }) => {
            const presentationId = presentationIds.at(index)
            if (!presentationId) throw required()
            return { presentationId, warehouseId, priceCents }
          }),
          'manual',
        )
      }
      return product
    })
  } catch (error) {
    throw mapConflict(error)
  }
}

/**
 * Applies a validated patch inside the caller's transaction; no permission
 * check. Supplier amounts in the patch are saved as a new cost of
 * `warehouseId` (required then), merged with that warehouse's current cost.
 */
export async function patchProduct(
  tx: Executor,
  actor: Actor,
  id: string,
  patch: ProductPatch,
  warehouseId?: string,
): Promise<Product> {
  const values = cleaned(patch)
  const { own, touched, amounts } = splitAmounts(values)
  const stored = await loadProduct(tx, id)
  await requireSupplier(tx, values.supplierId)
  if (touched) {
    if (!warehouseId) throw needsWarehouse()
    await requireWarehouse(tx, warehouseId)
    const merged = await mergedCost(tx, warehouseId, id, amounts)
    requireNetCost(merged)
    await insertCosts(
      tx,
      actor,
      [{ ...merged, warehouseId, productId: id }],
      'manual',
    )
  }
  if (Object.keys(own).length) {
    const updated = await tx
      .update(products)
      .set(own)
      .where(eq(products.id, stored.id))
      .returning({ id: products.id })
    if (!updated.length) throw productNotFound()
  }
  return loadProduct(tx, id)
}

/** The warehouse's current cost with the given amounts laid over it. */
async function mergedCost(
  tx: Executor,
  warehouseId: string,
  productId: string,
  amounts: Partial<CostAmounts>,
): Promise<CostAmounts> {
  const stored = await currentCost(tx, warehouseId, productId)
  return {
    listPricePerPiece: amounts.listPricePerPiece ?? stored.listPricePerPiece,
    fixedDiscountPerPiece:
      amounts.fixedDiscountPerPiece ?? stored.fixedDiscountPerPiece,
    promotionPerPiece: amounts.promotionPerPiece ?? stored.promotionPerPiece,
  }
}

export async function updateProduct(
  actor: Actor,
  id: string,
  patch: ProductPatch,
  warehouseId?: string,
): Promise<Product> {
  authorize(actor, 'catalog.manage')
  cleaned(patch)
  try {
    return await db.transaction((tx) =>
      patchProduct(tx, actor, id, patch, warehouseId),
    )
  } catch (error) {
    throw mapConflict(error)
  }
}

/** Supplier cost per piece, fixed discount and promotion, in ten-thousandths. */
export type PieceCost = Pick<ProductFields, (typeof amountKeys)[number]>

/**
 * Saves the supplier amounts of a product in one warehouse as a new cost row;
 * only the owner may. Keys other than the three amounts are ignored, and the
 * result is checked merged with the warehouse's current amounts. Other
 * warehouses keep their cost.
 */
export async function savePieceCost(
  actor: Actor,
  id: string,
  cost: PieceCost,
  warehouseId: string,
): Promise<Product> {
  authorize(actor, 'catalog.cost')
  const { amounts, touched } = splitAmounts(
    cleaned({
      listPricePerPiece: cost.listPricePerPiece,
      fixedDiscountPerPiece: cost.fixedDiscountPerPiece,
      promotionPerPiece: cost.promotionPerPiece,
    }),
  )
  return db.transaction(async (tx) => {
    await loadProduct(tx, id)
    await requireWarehouse(tx, warehouseId)
    if (touched) {
      const merged = await mergedCost(tx, warehouseId, id, amounts)
      requireNetCost(merged)
      await insertCosts(
        tx,
        actor,
        [{ ...merged, warehouseId, productId: id }],
        'manual',
      )
    }
    return loadProduct(tx, id)
  })
}

/** Active products: what every picker and the store offer. Archived ones are left out. */
export async function listProducts(_actor: Actor): Promise<Array<Product>> {
  return (await loadProducts(db)).filter((product) => !product.archivedAt)
}

/** The whole catalog, archived products included (the "Archivados" filter). */
export async function listAllProducts(_actor: Actor): Promise<Array<Product>> {
  return loadProducts(db)
}

export async function getProduct(_actor: Actor, id: string): Promise<Product> {
  return loadProduct(db, id)
}
