# Costo de proveedor por almacén

Contexto: Tejupilco y Arcelia están en estados distintos; el costo del proveedor debe poder variar por almacén sin afectar al otro. Hoy vive global en `products` (`list_price_per_piece`, `fixed_discount_per_piece`, `promotion_per_piece`, diezmilésimos de peso).

## T1 — Entrega 1: historial de costo por almacén

- Tabla nueva `product_costs` (módulo catalog o pricing, según `code-organization`): `id`, `warehouse_id`, `product_id`, los tres montos (mismas unidades y CHECK que `products_supplier_amounts_min`), `effective_from` con `clock_timestamp()`, `created_by`, `reason`, `source` (`manual` | `bulk` | `reception` | `migration`), `created_at`. Solo inserción: trigger como `presentation_prices` (`drizzle/0004_pricing.sql`) y reutilizar `append_only_no_truncate()`. Índice "actual" (`warehouse_id, product_id, effective_from`).
- Migración `drizzle/00NN_...sql` + snapshot/journal: copia un renglón por almacén × producto desde los valores actuales de `products` (`source='migration'`). No cambia ningún número.
- Lecturas y escrituras pasan a la tabla con el almacén correspondiente:
  - catalog: `services/products.ts` (`createProduct` escribe costo para todos los almacenes; `patchProduct`/`savePieceCost` escriben para el almacén indicado), tarjetas/diálogos que muestran costo.
  - pricing: `lib/product-costs.ts` (`saleCheck`, `netCostPerPieceOf`, `costPatchIfChanged`), `lib/piece-cost-draft.ts`, `forms/product-prices-dialog.tsx` (usa el almacén ya elegido para precios).
  - inventory: `supplier-orders.ts`, `supplier-order-edit.ts`, `reception-extras.ts`, `box-products.ts` copian el costo del almacén de la orden; `reception-prices.ts` `saveCatalogPrices` escribe en el almacén de la orden.
  - seeds (`db/seed/*`, `prod/products.json`): costo por cada almacén.
- No tocar: snapshots de `purchase_lines` y `lots.received_cost_cents`, reportes basados en lote, `route_pay_cents`.
- Las columnas de `products` se quedan (sin lecturas nuevas) como respaldo; se borran en una entrega 2 aparte.
- Permisos: mantener `catalog.cost`.
- Tests: ajustar los existentes y agregar: cambiar costo en Arcelia no altera Tejupilco; la migración conserva valores; el historial rechaza UPDATE/DELETE.

## T2 — Entrega 2 (posterior, no ahora): borrar columnas de costo de `products`.
