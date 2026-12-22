/**
 * Production seed: loads the versioned catalog snapshot (JSON next to this
 * file, exported from the dev database) and creates the owner. It only runs
 * on an empty, migrated database and never deletes anything. Original UUIDs
 * are kept so every foreign key in the snapshot lines up.
 * Sale prices, stock, purchases, sales and store accounts are not seeded.
 */
import { count } from 'drizzle-orm'
import { db } from '#/db'
import { user } from '#/db/auth-schema'
import { AppError } from '#/lib/errors'
import { minPasswordLength } from '#/lib/auth'
import { bootstrapOwner } from '#/modules/access/services/access'
import { businessSettings } from '#/modules/business/db/schema'
import {
  presentations,
  productCategories,
  products,
  suppliers,
} from '#/modules/catalog/db/schema'
import { customers } from '#/modules/customers/db/schema'
import { applyAddresses } from '#/modules/customers/services/branch-sync'
import { productCosts } from '#/modules/pricing/db/schema'
import { warehouses } from '#/modules/warehouses/db/schema'
import businessSnapshot from '#/db/seed/prod/business-settings.json'
import customerSnapshot from '#/db/seed/prod/customers.json'
import presentationSnapshot from '#/db/seed/prod/presentations.json'
import productSnapshot from '#/db/seed/prod/products.json'
import supplierSnapshot from '#/db/seed/prod/suppliers.json'
import warehouseSnapshot from '#/db/seed/prod/warehouses.json'

export const defaultOwnerName = 'Administrador'
export const defaultOwnerEmail = 'admin@tejulacteos.store'

export type ProdSeedInput = { name?: string; email?: string; password: string }

export type ProdSeedSummary = {
  warehouses: number
  suppliers: number
  products: number
  presentations: number
  customers: number
  owner: string
}

async function assertEmpty() {
  const counts = await Promise.all(
    [warehouses, suppliers, products, customers, user].map((table) =>
      db.select({ value: count() }).from(table),
    ),
  )
  if (counts.some(([row]) => row.value > 0)) {
    throw new AppError(
      'conflict',
      'La base ya tiene datos. La seed de producción solo corre sobre una base vacía.',
    )
  }
}

export async function seedProd(input: ProdSeedInput): Promise<ProdSeedSummary> {
  const name = input.name?.trim() || defaultOwnerName
  const email = input.email?.trim() || defaultOwnerEmail
  if (input.password.length < minPasswordLength) {
    throw new AppError(
      'invalid',
      `La contraseña debe tener al menos ${minPasswordLength} caracteres.`,
    )
  }
  await assertEmpty()

  // Catalog first, all or nothing, parents before children.
  await db.transaction(async (tx) => {
    await tx.insert(warehouses).values(warehouseSnapshot)
    await tx.insert(suppliers).values(supplierSnapshot)
    const icons: Record<string, string> = {
      Lácteos: 'dairy',
      Bebidas: 'beverages',
    }
    const used = [...new Set(productSnapshot.map((row) => row.category))].sort(
      (a, b) => a.localeCompare(b, 'es'),
    )
    await tx
      .insert(productCategories)
      .values(
        used.map((category, position) => ({
          name: category,
          icon: icons[category] ?? 'groceries',
          position,
        })),
      )
      .onConflictDoNothing()
    await tx.insert(products).values(productSnapshot)
    await tx.insert(presentations).values(presentationSnapshot)
    // Existing customers all belong to Tejupilco (the snapshot predates warehouses).
    const tejupilco = warehouseSnapshot.find(
      ({ name: warehouse }) => warehouse.toLowerCase() === 'tejupilco',
    )!
    const seeded = await tx
      .insert(customers)
      .values(
        customerSnapshot.map((row) => ({ ...row, warehouseId: tejupilco.id })),
      )
      .returning()
    for (const customer of seeded) {
      await applyAddresses(tx, customer, customer.addresses)
    }
    // A migration already creates the singleton row (id 1): overwrite it.
    for (const row of businessSnapshot) {
      await tx
        .insert(businessSettings)
        .values({ id: 1, ...row })
        .onConflictDoUpdate({ target: businessSettings.id, set: row })
    }
  })

  const owner = await bootstrapOwner({ name, email, password: input.password })
  // The snapshot's supplier amounts become the cost of every product in every
  // warehouse; they need the owner as author, so they follow the bootstrap.
  const costRows = warehouseSnapshot.flatMap(({ id: warehouseId }) =>
    productSnapshot.map((row) => ({
      warehouseId,
      productId: row.id,
      listPricePerPiece: row.listPricePerPiece,
      fixedDiscountPerPiece: row.fixedDiscountPerPiece,
      promotionPerPiece: row.promotionPerPiece,
      createdBy: owner.id,
      reason: 'Catálogo inicial',
      source: 'migration' as const,
    })),
  )
  for (let start = 0; start < costRows.length; start += 1000) {
    await db.insert(productCosts).values(costRows.slice(start, start + 1000))
  }
  return {
    warehouses: warehouseSnapshot.length,
    suppliers: supplierSnapshot.length,
    products: productSnapshot.length,
    presentations: presentationSnapshot.length,
    customers: customerSnapshot.length,
    owner: owner.email,
  }
}
