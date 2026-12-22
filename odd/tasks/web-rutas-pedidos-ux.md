# Web: flujo de Rutas y Pedidos más cómodo

Branch: `dev` (AGENTS.md: every commit goes to `dev`, never `main`). Web only (`abasto-web`), page `/rutas` plus the link from Ventas.
Conventions: load `/home/onix/.agents/skills/code-organization/SKILL.md` first, then `.agents/skills/ui-sdk/SKILL.md` for UI. UI copy es-MX, code English. Reuse the console look (Ventas list), not `/tienda`.

## Specs

User request, verbatim: "Mejoremos el flujo de rutas y pedidos en la app web, esto significa operabilidad mas comoda en cuanto a UX y UI, checa, toma algunas capturas y mejora". The items below are the design derived from the screenshots.

- **S1 Days with work are visible.** Pedidos opened on an empty tomorrow while 7 orders were overdue. `listDeliveryDays(actor, { warehouseId })` returns `{ today, days: [{ date, review, ready, out }] }`, ascending, only days with an open order (`orders.status = 'Reservado'`): `review` = delivery `Pendiente` without `readyAt`, `ready` = `Pendiente` with `readyAt`, `out` = `En camino`. Same authorization and delivery-enabled check as `listDeliveryOrders`. The tab shows one chip per such day (overdue in red), plus Hoy and Mañana always.
- **S2 Opening day.** Today when an outing of today is open or orders wait (review or ready) for today; else the day a new order is delivered when orders wait for it; else the nearest later waiting day; else the latest overdue waiting day; else the day a new order is delivered.
- **S3 Bulk «Listo».** `setOrdersReady(actor, { warehouseId, orderIds, ready })`: all or nothing in one transaction, same rules and messages as `setDeliveryReady`, orders of another warehouse are `not_found`, 1–100 ids, duplicates ignored.
- **S4 Move to another day.** `moveOrdersToDay(actor, { warehouseId, orderIds, date })`: only orders `Reservado` with delivery `Pendiente`; `date` is a valid day not before today (business time zone); all or nothing; keeps `readyAt` and rider. Errors in es-MX like the neighbors.
- **S5 List.** Filters with counts «Por salir», «Con repartidor», «Terminados», «Todos»; search by customer, code, address; select all; the bar offers the next step of the selection (Marcar listos → Asignar a repartidor) and «Cambiar día»; each row has its code, address with references, phone link, distance and one next step; cards on the phone. `DeliveryOrderRow` gains `createdAt: Date` and `distanceKm: number`.
- **S6 Review in a row.** The products dialog saves edits and marks ready in one step, and goes on to the next order to review with its position.
- **S7 Assign.** Riders as options showing the orders they already have that day, or why they are not available.
- **S8 Connections.** Salidas says how many orders wait for a rider and links to their day; the Pedidos tab carries the count; Ventas links a delivery order to its day in Rutas › Pedidos; an assigned order links to its outing on the map.
- **S9 Unchanged.** Stock, cash, settle, assign and unassign rules; direct assignment from Ventas.

## Tasks

- [x] T1 Server: S1–S4 and the two new row fields · worker · commit: 26c1ba2
- [x] T2 UI: S1, S5–S8 · inline · commit: 4ce1ccc
- [x] T3 Browser check on desktop and phone, suite, docs · inline · commit:

## Log

- L1 (user, 22 dic 2026): "Mejoremos el flujo de rutas y pedidos en la app web, esto significa operabilidad mas comoda en cuanto a UX y UI, checa, toma algunas capturas y mejora"
- L2 (screenshots before): Pedidos opens on an empty day; marking ready needs one dialog per order; checkboxes disabled without a reason; delivered mixed with pending; no code, search or counts; on the phone only the customer column fits; Salidas empty with 8 orders waiting.
- L3 (browser, local database restored afterwards): Pasar a hoy (7 orders), review in a row with Enter, remove a line, bulk «listo», assign 8 to one rider with OSRM, Ver en mapa, Ventas → Rutas; also at 390px. Found and fixed there: the success toast covered «Asignar a repartidor»; the quantity was cut off in the review dialog on the phone.
- L4: moving an order also deletes its pending stop in a leftover draft plan, otherwise it could not be assigned on the new day.
- L5 (user): "continua". Added to the same flow: Recorridos asks before dropping unsaved points with the app's dialog instead of `window.confirm`, and an outing shows what is left to collect instead of «$0.00 de $0.00».
