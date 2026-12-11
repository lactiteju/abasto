# Precio de reparto (segundo precio de venta)

Petición: cada producto tiene dos precios de venta por almacén: **mostrador** (clientes que apartan/compran en almacén, pedidos, tienda) y **reparto** (cargas de repartidores). Sin distinguir proveedor.

## T1 — Canal de precio y uso en reparto

- `presentation_prices` gana `channel` text NOT NULL default `'counter'`, check in (`'counter'`,`'route'`). Migración: filas existentes quedan `counter`. Índices/lecturas "precio vigente" pasan a ser por (warehouse, presentation, channel). Sigue append-only.
- Lecturas de precio (`pricing/services/price-reads.ts` y derivados) aceptan canal; default `counter`, así mostrador/pedidos/tienda/reportes no cambian.
- Precio de reparto efectivo por presentación: precio `route` propio si existe; si no, el de `counter` (fallback). Regla de pieza: si existe precio `route` de la caja pero no de la pieza, la pieza se prorratea de la caja de reparto (nunca mezclar caja de reparto con pieza de mostrador).
- `riders/services/assignments.ts` `readPricing`/`allocationRows` usan el precio efectivo de reparto (se congela en la asignación como hoy). Vistas previas de carga/liquidación y notas de reparto usan el mismo.
- `setPrices` acepta canal; UI de precios (`pricing/forms/product-prices-dialog.tsx`, `warehouse-prices-dialog.tsx`, `card-prices.tsx`, historial) muestra y deja editar (solo owner) «Mostrador» y «Reparto» por presentación; reparto vacío muestra «igual que mostrador».
- Tests: fallback, regla de pieza, asignación usa precio de reparto, mostrador no cambia.

## T2 — Script de carga de precios de reparto (no se corre en prod en esta tarea)

`abasto-web/scripts/apply-route-prices.ts` (seguir el estilo de `scripts/apply-excel-prices.ts`), idempotente, con `--dry-run` que imprime tabla de cambios:
- Entrada JSON `scripts/route-prices-alpura-2026-12.json`: `{ code: boxPriceCents }` (ya generado).
- Para todos los almacenes: productos cuyo sku (lista separada por comas) o supplier_code coinciden con una clave → precio `route` de la presentación por defecto (caja) = valor. Productos sin clave (Lala y Alpura sin Excel) → copiar como `route` los precios `counter` vigentes propios de cada presentación (caja y pieza si la tiene propia).
- No insertar si el precio route vigente ya es igual. source `bulk`.

Aceptación: typecheck, lint y tests de pricing/riders/orders/counter en verde.

## T3 — Precio a reparto editable en la tarjeta del catálogo

En la tarjeta de producto del catálogo (`pricing/components/card-prices.tsx` y donde se monte en catálogo), debajo de «Precio estándar en <almacén>» (Pieza/Caja), mostrar «Precio a reparto en <almacén>» (Pieza/Caja). Si no hay precio route propio, mostrar el efectivo (fallback a mostrador) marcado «igual que mostrador». El dueño puede editarlo ahí mismo (caja y pieza), guardando con `setPrices` canal `route`; staff solo lo ve. Tests de componente/servicio.
