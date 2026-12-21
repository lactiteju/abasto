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
## T4 — Reparto a domicilio (dormido)
## T5 — Notificaciones push
Each is detailed when the previous lands.
