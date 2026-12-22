# Rutas (repartidor) y Pedidos (cliente): refinado de la app móvil

Clearer rider route and customer orders in abasto-mobile, plus two additive API fields. Branch: `dev` only (repo rule);
`main` is production and is not touched. No migrations.

## Specs
User: "Quiero que dejes super refinado el apartado de rutas y pedidos por parte de la app ... mejorar la experiencia visual y evitar friccion y confusion por parte del usuario". Everything below was proposed to the user and approved ("Todo, con productos por parada"; "Impleméntalo directo").

Common: keep the current palette, `BrandText`, `rounded-2xl border border-border-warm bg-white` blocks; text never under 11 px; touch targets 44 px or more (56 px for the rider's main actions); no overflow at 360 px; status never by color alone; UI copy in Spanish (tú), code and comments in English.

### API
- S1: `GET rider/today` stops carry `lines` (productName, presentationName, quantity). `GET orders` lines carry `presentationId`. Both have defaults in the contract, so an app talking to an older server still parses. The persisted query cache may hold older data WITHOUT these fields and is not re-parsed: the app must read `stop.lines ?? []` and `line.presentationId ?? null`.

### Rutas (rider)
- S2 header: one floating row: a white card with "3 de 8 paradas", a thin progress bar and a connection line, then "Vender" (only when selling is possible) and "Lista". The connection line is a pure tested function: offline with queued marks/sales "Sin señal · 2 por enviar"; offline "Sin señal · datos de 2:14 p.m."; queued "Enviando 2…"; else "Actualizado 2:14 p.m.". A failed refresh with cached data counts as without connection. "Ver todo" becomes a floating button above the bottom sheet, at the right.
- S3 notices: one slot under the header, in normal flow (no hardcoded tops), showing only the most urgent: refused mark, refused sale, location denied. Refused marks name their stop; closing one dismisses only that one and the next appears. Location denied has a button "Abrir ajustes" and recovers by itself when the app returns with the permission granted.
- S4 start: with an active outing not started on this phone and nothing marked yet, the sheet shows "Tu ruta de hoy": stops, km and estimated time when known, cash to collect, and before any system permission prompt this disclosure: "Al empezar, compartes tu ubicación con el almacén, incluso con la app cerrada o en segundo plano, hasta que termine la ruta." Button "Empezar ruta". Permission prompts and tracking begin only after it (or if something is already marked). The choice is remembered per run/assignment id in MMKV, so new ids added to a started outing do not ask again.
- S5 stop card, in order: eyebrow "Siguiente parada" or "Parada N", number, customer, address, references as a visible note; "Cobrar $X" with "Paga con $Y · cambio $Z" when known; products to hand over (quantity × presentation, product), first 3 and "Ver N más"; "Cómo llegar" and "Llamar"; then a full-width green "Entregado" and below it a secondary outlined "No se pudo entregar". Points keep "Visitado" as the only main action. A selected stop that is not the next one offers "Ir a la siguiente".
- S6 "Cómo llegar": the first time asks Google Maps or Waze and remembers it (MMKV); afterwards one tap opens it, and a small "Cambiar" lets the rider choose again.
- S7 undo: after marking, a bar above the sheet says what was marked ("Parada 3 entregada") with "Deshacer" for 6 seconds. The mark is stored at once (survives a restart) but is not sent while the window is open; undo removes it from the queue. Going to background ends the window and sends. A device clock moved backwards can never hold a mark longer than 6 seconds. Later marks keep their order. No undo once sending may have begun.
- S8 no flicker: when the server confirms a mark, the stop never shows as "Pendiente" again while the refresh arrives (write the confirmed mark into the `['rider','today']` cache before dropping it from the queue). A batch with only refused marks also refreshes `rider/today`.
- S9 end: with every stop done, "Ruta terminada": delivered, not delivered, visited (only the ones that apply), cash collected on deliveries ("Efectivo de entregas"), orders to return to the warehouse, and how many marks or sales are still unsent. An open route without stops says "Salida abierta, sin paradas" and offers "Vender" instead of "Sin ruta para hoy".
- S10 sign out: stops background tracking and clears the location buffer and both queues; tracking also stops when the session ends by itself. It is blocked, with the reason visible, while marks OR sales are unsent; during an active outing it asks for confirmation inline ("Dejarás de compartir tu ubicación").
- S11 map: pins keep their look with a 44 px touch area; fitting and centering use the real measured height of the header and the sheet, so the focused pin is not hidden behind the sheet.

### Pedidos (customer)
- S12 live: while an order is open the list refreshes by itself: every 30 s with one "En camino", every 60 s with another active one, never otherwise. It also refreshes when the app returns to the foreground and when an order notification arrives while the app is open. Nothing polls in the background.
- S13 one word: the customer always reads "pedido". "Cancelar pedido", "Conservar pedido", "Productos de tu pedido"; no "apartado", "mercancía" or "liquidación" in orders, checkout, confirmation, incident report, home status and product logistics. Sentence case titles ("Confirma tu pedido", "Pedido confirmado", "Reportar un problema"). Saying that the warehouse keeps the products until a date stays, in plain words ("Te lo guardamos hasta…").
- S14 pay: an open order says under its headline "Pagas $X en efectivo al recibir" (delivery) or "... al recoger" (pickup); with cash tendered above the total also "Cambio: $Z".
- S15 reorder: "Volver a pedir" on closed orders, in the history card and in the detail (secondary button in the detail of an open one is not needed). It selects the order's warehouse, makes the cart hold at least the ordered quantity of each line (tapping twice never doubles) and opens the cart. Hidden when no line has a `presentationId` or the warehouse is not among the customer's.
- S16 out of range: the quote message has a button "Recoger en almacén" that switches the checkout to pickup.
- S17 cancel: while cancelable, a delivery order says until when ("Puedes cancelar hasta el ..."), and the button goes away once that time passes with the screen open.
- S18 remove dead support texts that do nothing: "Mesa de Ayuda Tendero (24/7)" and "Llamar a Soporte Inmediato" with its hours.

## Tasks
- [x] T1 (S1) Contract and API fields with tests. inline. 6ea1e3f
- [x] T2 (S2-S11) Rider route. delegated (context backstop). da2b502, 3b2a347
- [x] T3 (S12-S18) Customer orders and checkout. delegated (context backstop). 8d9982a, 3b2a347
- [x] T4 Independent verification and browser check at 390 and 360 px. delegated + inline.

## Log
- L1 (user, verbatim): "Quiero que dejes super refinado el apartado de rutas y pedidos por parte de la app, que me recomiendas para mejorar la experiencia visual y evitar friccion y confusion por parte del usuario, que por cierto la app main esta en produccion"
- L2 (user, choices): "Todo, con productos por parada (recomendado)"; "Implementarlo directo (recomendado)".
- L3 (user, verbatim): "Me desconcierta que es una linea recta y no un camino [Image #1]". The line came from the fake routing provider used in the browser check. With OSRM the path follows the road. S11 changed: focusing a stop frames the way from the rider (or the warehouse) to it, instead of only the pin.
- Evidence: web riders+store+deliveries 497 pass, notifications 16 pass; mobile jest 129 pass, tsc and eslint clean. Browser at 390 and 360 px on a throwaway copy of the dev database: start, undo, offline mark and resend, end, sign out, reorder twice, out of range to pickup, place, cancel, cash formats.
- Verifier found 7 defects on 8d9982a; all fixed in 3b2a347 and rechecked. Native review of 3b2a347 approved (risk, resilience, reliability). 6ea1e3f..3b2a347 as a whole exceeds the native context budget, so da2b502 and 8d9982a have the verifier only.
- Open, low: background sharing may stay off if the server closes an outing and the same or a new one becomes active while a late answer arrives, until the screen remounts; on native a leg to a very close stop may zoom to 18 instead of 16; a late first GPS fix does not re-frame the leg; when a session ends by itself, unsent marks and sales stay on the phone.
- Not checked: real devices (permissions, background tracking, push, native map).
- Release order: web/API first, then a new APK (no OTA channel configured). Production needs `OSRM_URL` for road paths.
