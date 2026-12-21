# Fase 2: fotos, registro, incidencias, reparto (dormido) y avisos

Base: `odd/tasks/mobile-dairy-cash.md` (fase 0+1, done). Same rules: keep the
current mobile UI and its structure (no reorganizing); web follows its own
module layout (`src/modules/<feature>/{db,lib,server,services,components,hooks}`).
Migrations are additive and must apply cleanly on data like production
(defaults/backfills, no NOT NULL without a value). Every task ships with tests,
`tsc` clean in the touched apps, and the store/mobile API suites green.
Mobile API endpoints go under `/api/mobile/v1` with contracts in
`@abasto/store-contracts`; feature flags in `GET config`.

Decisions (user, 20 dic 2026):
- **Storage:** S3-compatible. Local/dev uses **RustFS** in
  `abasto-web/docker-compose.yml`; production will be Cloudflare R2 (same
  client, different env). No bucket/keys exist yet.
- **Registro:** request from the app with: nombre del negocio, nombre del
  responsable, teléfono/WhatsApp, correo, dirección, almacén donde comprará,
  foto de la fachada. Approved by the **owner or the manager of the chosen
  warehouse**. Approving creates the customer + store access (reuse
  `grantStoreAccess`). Customer learns by **push notification**.
- **Incidencias:** types dañado, faltante, producto equivocado; with photo.
  Window: **same day** as pickup/delivery. Resolution: **reposición** or
  **solo registro (se arregla en persona)**. No credit, refunds or discounts.
- **Reparto a domicilio (dormant, behind `features.delivery`):** complete
  model: fulfilment type, delivery address, statuses (En camino, Entregado),
  rider assignment, **delivery fee and zones**. Off by default; with the flag
  off nothing changes for web or app users.
- **Push notifications (Expo push):** apartado confirmado, apartado por
  vencer, apartado vencido, pedido entregado/recogido, incidencia resuelta,
  registro aprobado.

## T1 — Object storage + product photos (done, 20 dic 2026)
Allowed: `abasto-web/**` (not `.env*`), `abasto-mobile/src/**`, `packages/store-contracts/**`, `bun.lock`, `odd/tasks/mobile-phase2.md`.
- RustFS service (+ bucket bootstrap) in `docker-compose.yml`; document the
  needed env vars in `abasto-web/README` or an env template the policy allows
  (S3 endpoint, region, bucket, keys, public base URL).
- `src/lib/storage` (or `integrations/`) S3 client: presigned/ server upload,
  delete, public URL. Fails clearly when not configured.
- Web catalog: upload/replace/remove a product photo (sets `products.imageUrl`).
- Images validated (type, size), resized/compressed if a lib already exists.
- Mobile already renders `imageUrl`; check it shows.

## T2 — Registro con aprobación (done, 20 dic 2026)
Note: `POST registrations` is rate limited (5 / 15 min per IP, `rate_limited` 429) with in-memory state, so it is per server instance. Upload size is enforced on the actual stream, not only Content-Length.
Allowed: `abasto-web/**` (not `.env*`), `abasto-mobile/src/**`, `packages/store-contracts/**`, `bun.lock`, `odd/tasks/mobile-phase2.md`.
- Web module (e.g. `modules/customers` or a new `registrations`): table of
  requests (fields from Decisions, warehouse, facade photo key, status
  Pendiente/Aprobada/Rechazada, reviewer, reason, timestamps, and a nullable
  `pushToken` column for T5). Migration via `drizzle-kit generate`.
- Public mobile endpoints (rate-limited or at least size-validated):
  `POST registrations` (multipart or JSON + photo upload using the T1
  storage) and `GET registrations/:id` status by an unguessable id/token the
  app keeps. Validate phone/email; reject duplicates that are still pending.
- Web UI (ui-sdk, existing Clientes area style): list pending requests,
  detail with photo, Aprobar (choose username + password, creates customer
  in that warehouse + `grantStoreAccess`) / Rechazar (reason). Authorized for
  the owner or the manager of the request's warehouse; others see nothing.
- `features.selfRegistration` becomes `true`.
- Mobile: the existing `registro-negocio` screen (keep its UI; adapt fields to
  the list, remove the fiscal/credit copy, photo with expo-image-picker or
  camera) submits the request and then shows its status (Pendiente/
  Aprobada/Rechazada with reason); "Registrar mi negocio" on login opens it.
- Tests for service, authorization (owner vs manager of other warehouse), and
  endpoints.
Notes (as built): table `registration_requests` (migration `0049_registration_requests`);
module `abasto-web/src/modules/registrations`; public endpoints `GET registrations/warehouses`,
`POST registrations` (multipart + `photo`), `GET registrations/:id` (row uuid = token);
approval via `attachStoreLogin` (shared with `grantStoreAccess`) in one transaction;
approver = owner or manager of the request's warehouse (`warehouse.operate`).
No IP rate limit yet: body/photo size capped at 5 MB and one pending request per phone/email per warehouse.
`pushToken` column is unused until T5.

## T3 — Incidencias (done, 20 dic 2026)
Allowed: `abasto-web/**` (not `.env*`), `abasto-mobile/src/**`, `packages/store-contracts/**`, `bun.lock`, `odd/tasks/mobile-phase2.md`.
- Web module `incidents`: table (order, order line/product + presentation,
  type Dañado/Faltante/Producto equivocado, quantity, description, photo
  key, status Abierta/Resuelta, resolution Reposición/Solo registro, resolver,
  note, timestamps). Migration via drizzle-kit, applied locally.
- Rules: only the order's customer; only orders `Recogido` (later also
  delivered); only the **same calendar day** (business timezone used by the
  orders module) as pickup; quantity ≤ line quantity; one open incident per
  line. Reposición does NOT move stock automatically unless the inventory
  module already has a clean way; otherwise it records it and the counter
  handles stock by hand (say which in the report).
- Mobile endpoints: `POST orders/:id/incidents` (multipart with photo, reuse
  the T2 stream size cap and rate limiter), `GET incidents` (mine).
  `features.incidents` becomes true.
- Web UI (ui-sdk, counter/mostrador style): list of open incidents per
  warehouse with photo, resolve with Reposición or Solo registro + note.
  Authorized: owner or staff of that warehouse with the counter permission.
- Mobile: keep the existing `reporte-incidencias` screen and the Pedidos entry
  point; wire them (product from the order, type, quantity, photo, note),
  show each incident's status on the order. Remove credit/refund copy only.
- Tests: rules (same day, ownership, status, quantity), authorization,
  endpoints.
Notes (as built): table `incidents` (migration `0050_incidents`); module
`abasto-web/src/modules/incidents`; endpoints `POST orders/:orderId/incidents`
(multipart + `photo`, 5 MB stream cap shared via `readPhotoForm`, 10 per 15 min per
customer) and `GET incidents`; orders now expose `pickedUpAt` and line `id`.
Web: open-incidents panel on Ventas (`/mostrador`), owner or `warehouse.operate`.
Reposición only records the outcome; it does not move stock (counter adjusts by hand).
`features.incidents` is `true`.
## T4 — Reparto a domicilio (dormido) (done, 20 dic 2026)
Allowed: `abasto-web/**` (not `.env*`), `abasto-mobile/src/**`, `abasto-mobile/app.json`, `packages/store-contracts/**`, `bun.lock`, `odd/tasks/mobile-phase2.md`.

Rules (user, 20 dic 2026): zones are **distance rings from the warehouse
(km, straight-line haversine)**, each with a **fixed fee**; beyond the last
ring there is no delivery. Riders are the **existing riders of the Repartos
module** (`modules/riders`). No time slot: it goes out with the next route.
The **warehouse manager marks En camino and Entregado from the counter**.
Payment is cash to the rider (keep "¿Con cuánto pagarás?" → store
`cashTenderedCents`).

- Migration (additive, defaults keep current behavior): warehouse latitude/
  longitude (nullable); `delivery_zones` (warehouse, max km, fee cents,
  ordered); `orders.fulfillment` ('pickup' default | 'delivery');
  `order_deliveries` 1-1 (address, references, phone, lat/lng, distance km,
  fee cents, cash tendered, rider id → riders, status Pendiente/En camino/
  Entregado, timestamps); `order_settings.delivery_enabled` default false.
- Order total includes the fee; delivery orders don't expire like pickup
  apartados while the delivery is Pendiente/En camino (state the exact rule
  you implement); Entregado closes the order as the equivalent of Recogido
  (cash in the drawer the same way pickup is charged — reuse the existing
  pickup/charge path, don't invent a new cash flow).
- Service: quote fee from coordinates (out of range → clear error), place
  delivery order, assign rider, mark En camino/Entregado, cancel. With the
  flag off every delivery path rejects with a clear error. Tests.
- Web (ui-sdk): Configuración gets the toggle (owner only) + warehouse
  coordinates + zone rings editor; Ventas/mostrador gets a deliveries panel
  (assign rider, En camino, Entregado) visible only when the flag is on.
- Mobile API: `config.features.delivery` reads the setting; `POST
  delivery/quote` ({warehouseId, lat, lng} → distance, fee or out of range);
  `POST orders` accepts fulfillment + delivery data; orders return
  fulfillment + delivery block (status, rider name, fee).
- Mobile (keep current UI): checkout shows Recoger / Reparto only when the
  flag is on; delivery uses the address card that already exists + current
  location (expo-location, permission text in app.json) to quote the fee and
  shows it in the summary; Pedidos shows the existing tracking block driven
  by the real delivery status and rider name.
- Leave the flag OFF in the local DB at the end; say how to turn it on.
Notes (as built): migration `0051_delivery_dormant`; module `abasto-web/src/modules/deliveries`.
Delivery orders stay `Reservado` (never lazily expired: `expireOverdueOrders` only takes `fulfillment='pickup'`)
until Entregado (closes as Recogido via `deliverInTx`, cash = declared amount or exact total) or cancelled.
Total = lines + frozen zone fee. Edit/reopen/direct pickup of delivery orders are refused. Endpoint `POST delivery/quote`.
Turn on: Configuración → Reparto a domicilio (owner), set warehouse lat/lng + rings, Activar. Flag is OFF locally.

## T5 — Notificaciones push (done, 20 dic 2026)
Allowed: `abasto-web/**` (not `.env*`), `abasto-mobile/src/**`, `abasto-mobile/app.json`, `packages/store-contracts/**`, `bun.lock`, `odd/tasks/mobile-phase2.md`.
- Expo push service (HTTP `https://exp.host/--/api/v2/push/send`, optional
  `EXPO_ACCESS_TOKEN`), behind a small sender in `src/lib` or `integrations`
  with a no-op/logging mode when disabled (tests and local dev never call the
  network).
- Table `push_devices` (user id nullable, registration request id nullable,
  expo token unique, platform, last seen, disabled). Migration via
  drizzle-kit (next number), applied locally.
- Mobile endpoints: `POST devices` (signed-in: attach token to the user),
  `DELETE devices/:token` (sign out). Registration flow: `POST registrations`
  accepts the token, stored in `registration_requests.push_token` (column
  exists from T2) so "registro aprobado" reaches a not-yet-customer.
- Events: apartado confirmado (order placed), apartado por vencer (N hours
  before `expiresAt`, pickup only; once per order; driven by the existing
  expiry job or a sibling scheduled job — reuse what exists), apartado vencido,
  pedido recogido/entregado, incidencia resuelta, registro aprobado. Send
  after the DB transaction commits (outbox table or post-commit call); a push
  failure never breaks the business action. Handle Expo `DeviceNotRegistered`
  by disabling the token.
- Copy in Spanish, short, no amounts beyond the order total.
- Mobile: request permission after login (and on the registration screen
  before submit), get the Expo push token (projectId from app config/EAS),
  register it; tapping a notification opens the order / registration status.
  Unregister on sign out. Web (Expo web) must not crash: skip push there.
- Tests: each event enqueues/sends the right message to the right tokens;
  failures don't roll back the action; DeviceNotRegistered disables.
Notes (as built): migration `0052_push_notifications` (`push_devices`, `push_outbox`); module
`abasto-web/src/modules/notifications`, sender `src/lib/push/expo-push.ts` (logs unless `EXPO_PUSH_ENABLED=true`).
Events are written to the outbox inside the business transaction (dedupe key = once per event) and flushed
right after commit (`flushPushSoon`) plus a 60 s Nitro-plugin sweep (`src/server/push-scheduler.ts`) that sends
"por vencer" (`PUSH_EXPIRY_REMINDER_HOURS`, default 3, capped to half the reservation), "vencido" for untouched
orders, and retries. `POST devices`, `DELETE devices/:token`; `POST registrations` takes optional `pushToken`/`pushPlatform`.
Tap opens Pedidos (`orderId`) or the registration status (`registrationId`).

