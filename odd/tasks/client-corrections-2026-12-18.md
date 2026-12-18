# Correcciones del cliente — 2026-12-18

## T1 — Traslados: cajas + piezas, menú de 3 puntos, imprimir/PDF
Surfaces: `abasto-web/src/modules/transfers/**` (and a new transfer print/PDF lib inside it).
- Enviado / Recibido per line, Carga column in the list, and the load dialog footer show boxes + loose pieces (e.g. `3 cajas + 5 piezas`) using the product's default box presentation factor (catalog `presentations.factor`), via `formatQuantity` from `#/modules/inventory/lib/quantity`. Totals: total cajas y piezas. Expose the factor/packName per line from `services/transfer-reads.ts`.
- Row actions in `components/transfers-tab.tsx` (Confirmar recepción, Cancelar) move into a 3-dots menu, reusing `abasto-web/src/components/row-actions-menu.tsx`. Menu also gets "Exportar PDF".
- Load dialog ("Carga del traslado") gets an "Imprimir" action (print / PDF), following the counter remission-note PDF pattern (`abasto-web/src/modules/counter/lib/remission-note-pdf.ts`).

## T2 — Nota de reserva sin sello PAGADO
Surfaces: `abasto-web/src/modules/counter/lib/remission-note*.ts`, and its caller(s).
- The remission note printed when reserving an order (pedido reservado / not yet paid) must not show the "PAGADO" stamp. Other notes keep it.

## T3 — No capturar más cajas que la existencia
Surface: the dialog with Cajas/Unidades inputs per product filtered by supplier (e.g. LALA) — find it (likely an order/assignment/transfer capture form).
- Boxes input must be limited to the available stock: cannot type/submit more than existence (cap the input max and validate).
