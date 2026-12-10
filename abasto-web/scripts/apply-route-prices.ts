/**
 * Loads rider-route prices («reparto») into every warehouse.
 * Usage: bun scripts/apply-route-prices.ts <route-prices.json> [--dry-run]
 * Input: { "<supplier code or sku>": boxPriceCents }.
 * Products matched by supplier code or any comma-separated SKU get that price
 * as the route price of their default presentation (the box). Products with
 * no key get their own current counter prices copied as route prices.
 * Idempotent: nothing is inserted when the current route price is equal.
 * With --dry-run it only prints the changes.
 */
import { readFileSync } from 'node:fs'
import { eq } from 'drizzle-orm'

import { db } from '#/db'
import { user } from '#/db/auth-schema'
import type { Actor } from '#/modules/access/lib/policy'
import { presentations, products } from '#/modules/catalog/db/schema'
import {
  currentOwnPrices,
  priceKey,
} from '#/modules/pricing/services/price-reads'
import { insertPrices } from '#/modules/pricing/services/prices'
import { warehouses } from '#/modules/warehouses/db/schema'

const [file] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const dryRun = process.argv.includes('--dry-run')
if (!file) {
  console.error(
    'Uso: bun scripts/apply-route-prices.ts <route-prices.json> [--dry-run]',
  )
  process.exit(1)
}
const boxPrices = JSON.parse(readFileSync(file, 'utf8')) as Record<
  string,
  number
>

const owner = (
  await db.select({ id: user.id }).from(user).where(eq(user.role, 'owner'))
).at(0)
if (!owner) throw new Error('No hay usuario dueño.')
const actor: Actor = { userId: owner.id, role: 'owner', assignments: new Map() }

const productRows = await db.select().from(products)
const productName = new Map(productRows.map((p) => [p.id, p.name]))
const presentationRows = await db
  .select()
  .from(presentations)
  .where(eq(presentations.active, true))

// Product → box route price from its codes (highest when codes disagree).
const keyed = new Map<string, number>()
for (const product of productRows) {
  const codes = [product.supplierCode, ...product.sku.split(',')]
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean)
  const hits = codes.filter((code) => code in boxPrices)
  if (hits.length)
    keyed.set(product.id, Math.max(...hits.map((c) => boxPrices[c])))
}

const fmt = (cents: number | null) =>
  cents === null ? '—' : `$${(cents / 100).toFixed(2)}`
let total = 0

for (const warehouse of await db.select().from(warehouses)) {
  const counter = await currentOwnPrices(db, [warehouse.id])
  const route = await currentOwnPrices(db, [warehouse.id], undefined, 'route')
  const changes: Array<{
    presentationId: string
    priceCents: number
    label: string
    from: number | null
  }> = []
  for (const p of presentationRows) {
    const key = priceKey(warehouse.id, p.id)
    const target = keyed.has(p.productId)
      ? p.isDefault
        ? keyed.get(p.productId)
        : undefined
      : counter.get(key)
    if (target === undefined) continue
    const from = route.get(key) ?? null
    if (from === target) continue
    changes.push({
      presentationId: p.id,
      priceCents: target,
      from,
      label: `${productName.get(p.productId)!} · ${p.name}`,
    })
  }
  console.log(`\n== ${warehouse.name}: ${changes.length} cambios`)
  for (const c of changes) {
    console.log(
      `${c.label.padEnd(70)} ${fmt(c.from).padStart(10)} → ${fmt(c.priceCents)}`,
    )
  }
  total += changes.length
  if (!dryRun && changes.length) {
    await db.transaction((tx) =>
      insertPrices(
        tx,
        actor,
        changes.map(({ presentationId, priceCents }) => ({
          warehouseId: warehouse.id,
          presentationId,
          priceCents,
          channel: 'route' as const,
        })),
        'bulk',
        'Precios de reparto Alpura 2026-12',
      ),
    )
    console.log('   guardado.')
  }
}

console.log(`\nCambios: ${total}`)
console.log(dryRun ? 'Simulación: no se guardó nada.' : 'Precios aplicados.')
process.exit(0)
