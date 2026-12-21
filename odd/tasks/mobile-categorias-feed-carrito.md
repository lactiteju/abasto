# Categorías administrables, feed de inicio, cards y carrito (mobile + web)

Categories become data managed in abasto-web by the owner or a warehouse manager, shown with their icon in abasto-mobile.
Home gets a vertical product feed; catalog cards and the cart get a better layout. Branch: feature/rutas.

## Specs
- S1: Home: "los botones de categorias estan muy grandes y son pocos para las categorias que deberia de haber en realidad, esto implica agregar categorias en la app web".
- S2: "Las categorias que no sean hardcodeadas, que sean agregadas por el encargado o dueno".
- S3: Home: "en la parte inferior quiero que aparezcan recomendaciones o productos destacados algo asi como un feed deslizable hacia abajo".
- S4: Catalog: "necesito que las categorias tambien aparezcan con su icono y que la fotografia del producto enbone su espacio"; "mejora las cards que si estan algo feitas".
- S5: Cart: "solo me gustaria que mejoraras el layout en general como el resto de apps con carritos".

- S10: Cart: "seria buena idea que debajo del resumen esten los productos asi" (the catalog's two-column grid, below the summary; replaces the horizontal rail).
- S6 (design, T1): table `product_categories` (id, name unique case-insensitive, icon key from `categoryIcons` in packages/store-contracts, position). `products.category` stays text holding the category name; renaming a category updates its products in the same transaction; deleting one in use is refused. Migration backfills rows only from categories existing products already use. No hardcoded category list remains anywhere (form, CSV import, CSV template).
- S7 (design, T1): the owner and any warehouse manager (encargado: staff with a `manager` assignment) can create, rename, change icon, reorder and delete categories; product creation stays owner-only. Unassigned staff, riders and customers are refused.
- S8 (design, T1): `GET /api/mobile/v1/categories` (`categoriesSchema`) in display order and `GET /api/mobile/v1/featured?warehouseId=` (`featuredSchema`): ids of published products by pieces sold in the last 90 days in that warehouse, cancelled orders excluded. Existing endpoints keep their shape.
- S9 (design, T2-T3): the app hides categories without products in the warehouse; the web dialog says so.

- S11: Orders tab: "este es la tab de pedidos, esta muy fea y vamos a mejorarla".
- S12 (design, T5): `/pedidos` is a compact list, one tappable card per order, that opens `/pedido?orderId=` with the full order. Same visual language as the cart and product cards: white `rounded-2xl border border-border-warm` blocks on the cream surface, no nested beige boxes, `rounded-full` primary buttons, 640 px max width, text never under 11 px, touch targets of 44 px or more.
- S13 (design, T5) card: status icon in a round tint + headline and detail from `orderHeadline` + chevron; for deliveries still open a 4-segment progress bar from `orderSteps`; up to 4 product photos 48 px with "+N"; footer with short code, "N bultos" and total. Tabs are "Activos" (with count) and "Historial". The active empty state links to the catalog.
- S14 (design, T5) detail, in order: header with back (falls back to `/pedidos` without history), code and date; status block with headline, detail and, for deliveries not cancelled, a vertical timeline with the real time of reached steps only; where (delivery address, phone, references; or the pickup warehouse); products in one block with photo, quantity × presentation, unit price when quantity > 1, line total; payment summary (products subtotal = total − fee, delivery fee, total, how it is paid incl. cash tendered); incidents reported; actions.
- S15 (design, T5) kept behavior: cancel with inline confirmation, pending and error states and the same visibility rule; report incident only when the feature is on and `canReportIncident`; it opens `/reporte-incidencias` with the order (its step 2 already asks the reason, so the intermediate sheet goes away). Removed because they did nothing: the support bar and "Llamar a Mesa de Ayuda".
- S16 (design, T5) order confirmation "Ver detalles", the home active-order button and order notifications open that order's detail.
- S17 (T5, done by the parent) order lines carry `imageUrl` (contract, service, test).

## Tasks
- [x] T1 (S2) Web: categories table, services, permissions, management dialog, product form uses it, S6-S8. delegated (context backstop).
- [x] T2 (S1,S2,S4) Contract + mobile API expose categories with icon; home and catalog consume them. inline.
- [x] T3 (S3,S4) Mobile product card redesign and home feed. inline.
- [x] T4 (S5,S10) Mobile cart layout. inline.
- [x] T5 (S11-S17) Mobile orders list and order detail; order line photos in the API. delegated (context backstop).

## Log
- L1 (user, verbatim): "Ok vamos a empezar de una, en la pantalla de inicio, los botones de categorias estan muy grandes y son pocos para las categorias que deberia de haber en realidad, esto implica agregar categorias en la app web [Image #1] , tambien en la parte inferior quiero que aparezcan recomendaciones o productos destacados algo asi como un feed deslizable hacia abajo. Aqui necesito que las categorias tambien aparezcan con su icono y que la fotografia del producto enbone su espacio [Image #2] tambien mejora las cards que si estan algo feitas. Aqui solo me gustaria que mejoraras el layout en general como el resto de apps con carritos [Image #3]"
- L2 (user, verbatim): "Las categorias que no sean hardcodeadas, que sean agregadas por el encargado o dueno"
- L3 (user, verbatim): "Esto es la vista de browser [Image #1]  ntp, seria buena idea que debajo del resumen esten los productos asi [Image #2] , que piensas?"
- Evidence: web full suite 2321 pass; 3 failures (getWarehouseStock, receiveSupplierOrder, owner dashboard) reproduce on the base commit. Focused web suites 328 pass after the list was compacted. Mobile jest 21 pass, tsc clean. Browser: categories create/duplicate/move/rename/delete as manager; home, catalog and cart at 390 px.
- Known gaps: `featured` ignores rider route sales; a rename racing a product save can leave an unlisted category name.
- L4 (user, verbatim): "Bueno sigamos con el rediseno, este es la tab de pedidos, esta muy fea y vamos a mejorarla [Image #1] [Image #2]"
- T1-T4 commits: 46aeda3 (web), 6722bda (mobile).
- T5 evidence: web store+deliveries suites 205 pass; mobile jest 29 pass, tsc clean, orders lint clean. Browser at 390 and 360 px: list, both details, back, cancel confirmation (not submitted), history; no horizontal overflow.
