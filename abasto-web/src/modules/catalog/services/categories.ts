import { categoryIcons } from '@abasto/store-contracts'
import { asc, eq, sql } from 'drizzle-orm'
import { db } from '#/db'
import { isUniqueViolation } from '#/db/errors'
import { AppError } from '#/lib/errors'
import { authorize } from '#/modules/access/lib/policy'
import type { Actor } from '#/modules/access/lib/policy'
import { productCategories, products } from '#/modules/catalog/db/schema'
import type { Executor } from '#/modules/catalog/services/product-reads'

export type CategoryInput = { name: string; icon: string }
export type CategoryPatch = Partial<CategoryInput>
export type CategoryDirection = 'up' | 'down'
/** `productCount` includes archived products: they keep the name too. */
export type Category = {
  id: string
  name: string
  icon: string
  productCount: number
}

const duplicate = () =>
  new AppError('conflict', 'Ya existe una categoría con ese nombre.')
const notFound = () =>
  new AppError('not_found', 'No encontramos esa categoría.')
const notListed = () =>
  new AppError('invalid', 'Elige una categoría de la lista.')

const sameName = (column: typeof products.category, name: string) =>
  sql`lower(btrim(${column})) = lower(${name})`

const inOrder = [
  asc(productCategories.position),
  asc(productCategories.name),
] as const

function cleaned(input: CategoryPatch): CategoryPatch {
  const values: CategoryPatch = {}
  if (input.name !== undefined) {
    values.name = input.name.trim()
    if (!values.name) {
      throw new AppError('invalid', 'Escribe el nombre de la categoría.')
    }
  }
  if (input.icon !== undefined) {
    if (!(categoryIcons as ReadonlyArray<string>).includes(input.icon)) {
      throw new AppError('invalid', 'Elige un icono de la lista.')
    }
    values.icon = input.icon
  }
  return values
}

/** One writer at a time, so positions and in-use checks cannot interleave. */
async function inCategoryWrite<T>(run: (tx: Executor) => Promise<T>) {
  try {
    return await db.transaction(async (tx) => {
      await tx.execute(
        sql`lock table ${productCategories} in share row exclusive mode`,
      )
      return run(tx)
    })
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicate()
    throw error
  }
}

const findCategory = async (tx: Executor, id: string) => {
  const found = (
    await tx
      .select()
      .from(productCategories)
      .where(eq(productCategories.id, id))
  ).at(0)
  if (!found) throw notFound()
  return found
}

/** Display order; any signed-in actor may read them. */
export async function listCategories(_actor: Actor): Promise<Array<Category>> {
  return db
    .select({
      id: productCategories.id,
      name: productCategories.name,
      icon: productCategories.icon,
      productCount: sql<number>`(select count(*)::int from ${products} where lower(btrim(${products.category})) = lower(${productCategories}.name))`,
    })
    .from(productCategories)
    .orderBy(...inOrder)
}

/** What the customer app shows: name and icon in display order. */
export async function listStoreCategories(): Promise<Array<CategoryInput>> {
  return db
    .select({ name: productCategories.name, icon: productCategories.icon })
    .from(productCategories)
    .orderBy(...inOrder)
}

export async function createCategory(actor: Actor, input: CategoryInput) {
  authorize(actor, 'categories.manage')
  const values = cleaned(input) as CategoryInput
  return inCategoryWrite(async (tx) => {
    const [{ next }] = await tx
      .select({
        next: sql<number>`coalesce(max(${productCategories.position}) + 1, 0)::int`,
      })
      .from(productCategories)
    const [created] = await tx
      .insert(productCategories)
      .values({ ...values, position: next })
      .returning()
    return created
  })
}

/** A rename moves the products that use the category, in the same transaction. */
export async function updateCategory(
  actor: Actor,
  id: string,
  patch: CategoryPatch,
) {
  authorize(actor, 'categories.manage')
  const values = cleaned(patch)
  return inCategoryWrite(async (tx) => {
    const current = await findCategory(tx, id)
    if (!Object.keys(values).length) return current
    const [updated] = await tx
      .update(productCategories)
      .set(values)
      .where(eq(productCategories.id, id))
      .returning()
    if (updated.name !== current.name) {
      await tx
        .update(products)
        .set({ category: updated.name })
        .where(sameName(products.category, current.name))
    }
    return updated
  })
}

export async function deleteCategory(actor: Actor, id: string) {
  authorize(actor, 'categories.manage')
  await inCategoryWrite(async (tx) => {
    const current = await findCategory(tx, id)
    const used = await tx
      .select({ id: products.id })
      .from(products)
      .where(sameName(products.category, current.name))
      .limit(1)
    if (used.length) {
      throw new AppError(
        'conflict',
        'No puedes eliminar una categoría que usan productos.',
      )
    }
    await tx.delete(productCategories).where(eq(productCategories.id, id))
  })
}

/** Swaps the category with its neighbour; at either end nothing changes. */
export async function moveCategory(
  actor: Actor,
  id: string,
  direction: CategoryDirection,
) {
  authorize(actor, 'categories.manage')
  await inCategoryWrite(async (tx) => {
    const ids = (
      await tx
        .select({ id: productCategories.id })
        .from(productCategories)
        .orderBy(...inOrder)
    ).map((row) => row.id)
    const from = ids.indexOf(id)
    if (from < 0) throw notFound()
    const to = direction === 'up' ? from - 1 : from + 1
    if (to < 0 || to >= ids.length) return
    ;[ids[from], ids[to]] = [ids[to], ids[from]]
    for (const [position, categoryId] of ids.entries()) {
      await tx
        .update(productCategories)
        .set({ position })
        .where(eq(productCategories.id, categoryId))
    }
  })
}

/** The managed spelling of `name`; refuses a name that is not in the list. */
export async function requireCategory(
  name: string,
  executor: Executor = db,
): Promise<string> {
  const found = (
    await executor
      .select({ name: productCategories.name })
      .from(productCategories)
      .where(sql`lower(${productCategories.name}) = lower(${name.trim()})`)
  ).at(0)
  if (!found) throw notListed()
  return found.name
}

/** For edits: the product's current category passes, a different one must be listed. */
export async function requireCategoryChange(
  productId: string,
  category: string | undefined,
): Promise<string | undefined> {
  if (category === undefined) return undefined
  const stored = (
    await db
      .select({ category: products.category })
      .from(products)
      .where(eq(products.id, productId))
  ).at(0)
  if (stored?.category === category) return category
  return requireCategory(category)
}
