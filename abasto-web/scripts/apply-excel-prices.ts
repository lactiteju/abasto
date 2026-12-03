/**
 * Applies supplier Excel prices (per piece) to every warehouse.
 * Usage: bun scripts/apply-excel-prices.ts <prices.json> [--apply]
 * Without --apply it only prints «current → new»; nothing is written.
 * Input: { "<supplier code>": { brand, name, pieceCents } }.
 * Each presentation gets pieceCents × factor. Products are matched by
 * supplier code or any comma-separated SKU; if several codes of one product
 * disagree, the higher price wins. Saved through setPrices (with history).
 */
import { readFileSync } from 'node:fs'
import { eq } from 'drizzle-orm'

import { db } from '#/db'
import { user } from '#/db/auth-schema'
import type { Actor } from '#/modules/access/lib/policy'
import { presentations, products } from '#/modules/catalog/db/schema'
import { listWarehousePrices } from '#/modules/pricing/services/price-reads'
import { setPrices } from '#/modules/pricing/services/prices'
import { warehouses } from '#/modules/warehouses/db/schema'

type Entry = {
  brand: string
  name: string
  pieceCents: number
  /** Exact box price; used when the presentation holds `perBox` pieces. */
  boxCents?: number
  perBox?: number
}

const [file] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const apply = process.argv.includes('--apply')
if (!file) {
  console.error('Uso: bun scripts/apply-excel-prices.ts <prices.json> [--apply]')
  process.exit(1)
}
const excel = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Entry>

const [owner] = await db
  .select({ id: user.id })
  .from(user)
  .where(eq(user.role, 'owner'))
if (!owner) throw new Error('No hay usuario dueño.')
const actor: Actor = { userId: owner.id, role: 'owner', assignments: new Map() }

const productRows = await db.select().from(products)
const presentationRows = await db
  .select()
  .from(presentations)
  .where(eq(presentations.active, true))

// Product → piece price from its codes (highest when codes disagree).
const pieceByProduct = new Map<
  string,
  { cents: number; codes: Array<string>; entry: Entry }
>()
const conflicts: Array<string> = []
for (const product of productRows) {
  const codes = new Set(
    [product.supplierCode, ...product.sku.split(',')]
      .map((code) => code.trim().toUpperCase())
      .filter(Boolean),
  )
  const hits = [...codes].filter((code) => excel[code])
  if (!hits.length) continue
  const prices = hits.map((code) => excel[code].pieceCents)
  if (new Set(prices).size > 1) {
    conflicts.push(
      `${product.name}: ${hits.map((c) => `${c}=$${excel[c].pieceCents / 100}`).join(', ')}`,
    )
  }
  const top = hits.find((c) => excel[c].pieceCents === Math.max(...prices))!
  pieceByProduct.set(product.id, {
    cents: Math.max(...prices),
    codes: hits,
    entry: excel[top],
  })
}

const updates = presentationRows
  .filter((p) => pieceByProduct.has(p.productId))
  .map((p) => ({
    presentationId: p.id,
    priceCents: (() => {
      const { cents, entry } = pieceByProduct.get(p.productId)!
      return entry.boxCents && entry.perBox === p.factor
        ? entry.boxCents
        : cents * p.factor
    })(),
    label: `${productRows.find(({ id }) => id === p.productId)!.name} · ${p.name}`,
  }))

const fmt = (cents: number | null) =>
  cents === null ? '—' : `$${(cents / 100).toFixed(2)}`

for (const warehouse of await db.select().from(warehouses)) {
  const current = new Map(
    (await listWarehousePrices(actor, warehouse.id)).map((row) => [
      row.presentationId,
      row.priceCents,
    ]),
  )
  const changed = updates.filter(
    (u) => current.get(u.presentationId) !== u.priceCents,
  )
  console.log(`\n== ${warehouse.name}: ${changed.length} cambios`)
  for (const u of changed) {
    console.log(
      `${u.label.padEnd(70)} ${fmt(current.get(u.presentationId) ?? null).padStart(10)} → ${fmt(u.priceCents)}`,
    )
  }
  if (apply && changed.length) {
    await setPrices(actor, {
      warehouseId: warehouse.id,
      prices: changed.map(({ presentationId, priceCents }) => ({
        presentationId,
        priceCents,
      })),
      reason: 'Lista de precios Excel LALA/Alpura',
    })
    console.log('   guardado.')
  }
}

console.log(`\nProductos con precio: ${pieceByProduct.size}`)
if (conflicts.length) {
  console.log('Códigos con precios distintos (se usó el mayor):')
  for (const line of conflicts) console.log(`  ${line}`)
}
console.log(apply ? '\nPrecios aplicados.' : '\nSimulación: no se guardó nada. Usa --apply para guardar.')
process.exit(0)
