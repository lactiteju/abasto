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

## T2 — Registro con aprobación
## T3 — Incidencias
## T4 — Reparto a domicilio (dormido)
## T5 — Notificaciones push
Each is detailed when the previous lands.
