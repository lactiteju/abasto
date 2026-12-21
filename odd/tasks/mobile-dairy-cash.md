# App mobile conectada a la web: fase 0 + fase 1

Replaces the earlier version of this file (that attempt was discarded and is in
`git stash` "mobile lácteos/efectivo"; do not apply it).

Decisions (user, 20 dic 2026):
- **Keep the current mobile UI.** Only change: colors (web store palette) and
  buying by **caja or pieza**. Hide what contradicts the business: card / SPEI
  / terminal payment, credit line, CFDI, offers, discounts, promo badges,
  strikethrough prices, IVA breakdown, "ganancia/margen". Nothing else is
  removed, merged, renamed or restructured.
- **Cash only, apartado.** Orders are reservations picked up at a warehouse
  and paid in cash (web `store` model). Delivery, tracking, incidents and
  self-registration are later phases: their screens stay as they are now.
- **Images:** later, with Cloudflare R2 (approved). Not in this task.
- No DB migrations in this phase. All web changes are additive; production
  behavior of the web must not change.

Web domain reference: `abasto-web/src/modules/store/services/storefront.ts`
(`getStoreCatalog`, `listStoreWarehouses`, `previewStoreCart`,
`placeStoreOrder`, `listMyOrders`, `cancelMyOrder`),
`store/services/store-access.ts` (`requireCustomer(headers)`),
`store/server/storefront.ts` (how server functions wrap them),
`src/lib/auth.ts` (better-auth + `username` plugin),
`src/routes/api/auth/$.ts` (server route pattern).

## T1 — Mobile API in the web (`abasto-web`)

Allowed: `abasto-web/src/**`, `abasto-web/package.json`, `packages/store-contracts/**`, root `package.json` (add the workspace only), `bun.lock`.

- `packages/store-contracts` (workspace package, name `@abasto/store-contracts`):
  zod schemas + inferred types for every request/response below. Plain TS, no
  web aliases. Both apps import it.
- better-auth: add `expo()` from `@better-auth/expo`; `trustedOrigins` gets the
  app scheme (read `scheme` from `abasto-mobile/app.json`) and, only outside
  production, `http://localhost:8081`.
- Server routes under `src/routes/api/mobile/v1/` (same pattern as the auth
  route), thin: parse with the contract, call the existing service, return
  JSON. Auth with `requireCustomer(request.headers)`; map `AppError` codes to
  401/403/404/409/422 with `{ error: { code, message } }`. CORS only for
  `http://localhost:8081` outside production.
  - `GET  config` (public): `{ minAppVersion, features: { delivery: false, selfRegistration: false, incidents: false } }`
  - `GET  me`: customer id and name
  - `GET  warehouses`, `GET catalog?warehouseId=`
  - `POST cart/preview`, `POST orders`, `GET orders`, `POST orders/:id/cancel`
  - `GET  buy-again?warehouseId=`: products the customer ordered before
    (most recent first, distinct, max 10), projected like the catalog. New
    read in `store/services`, with a test.
- Tests (vitest, existing db test helpers): contract parsing, auth required,
  one happy path per endpoint, buy-again ordering. Existing suite stays green.

## T2 — Mobile: colors, caja/pieza, hide (`abasto-mobile`, mock data)

Allowed: `abasto-mobile/src/**`.

- Palette: map the web `st-*` tokens from
  `abasto-web/src/modules/store/styles/store.css` onto the existing token
  names in `abasto-mobile/src/global.css` `@theme` (keep token names, change
  values) and replace hardcoded hex colors in components that are brand
  colors with tokens.
- Caja/pieza: mock products get `presentations` (`id`, `name`, `factor`,
  `priceCents`, `isDefault`, `availability`) like `StorePresentation`. Product
  cards, detail and cart show a Caja/Pieza selector in the current style; price
  and "precio por pieza" follow the selection; cart lines show which one.
- Hide (render nothing, keep surrounding layout): items listed in Decisions.
  Payment shows only "Efectivo" (keep "¿Con cuánto pagarás?"). Promo copy in
  the home banner becomes neutral copy about apartado; keep the banner.
- Everything else stays exactly as is. Keep diffs minimal; no new shared
  components unless needed for the selector.

## T3 — Mobile: wire to the API (after T1 and T2)

Allowed: `abasto-mobile/src/**`, `abasto-mobile/package.json`, `abasto-mobile/app.json`, `abasto-mobile/.env.example`, `bun.lock`.

Same rule as T2: keep the current UI; only replace mock data with API data
and add what is strictly needed. Contracts come from `@abasto/store-contracts`
(add it as a workspace dependency); endpoints are listed in T1 / the route
files under `abasto-web/src/routes/api/mobile/v1/`.

- API base URL from `EXPO_PUBLIC_API_URL` (document in `.env.example`; dev
  default `http://localhost:3000` or whatever port `abasto-web` dev uses).
- Auth: better-auth client with `expoClient` (scheme from `app.json`,
  storage `expo-secure-store`) + `usernameClient` (the web signs in by
  username). A login screen (`/login`) in the existing visual style; routes
  that need a customer redirect there when there is no session; "Cerrar
  sesión" in Cuenta signs out.
- Data: TanStack Query provider in the root layout, query persistence with
  MMKV, one small `fetch` client that sends the session cookie, parses with
  the contract and turns `{ error }` into a typed error. Hooks per feature
  (`modules/<feature>/hooks`).
- Selected warehouse and cart (lines of `{ presentationId, quantity }` per
  warehouse, like web `store/lib/cart.ts`) in a zustand store persisted in
  MMKV.
- Screens: catálogo, detalle, inicio ("Comprar nuevamente" = buy-again,
  categories from the catalog), carrito (totals from `cart/preview`),
  checkout (`POST orders`; with `features.delivery` false the address card
  becomes a warehouse choice and copy says pick up and pay cash; show
  `expiresAt`), confirmación (real order code and deadline), pedidos (list and
  cancel; tracking/rider block only when delivery is on), cuenta (`me`).
- Feature flags from `GET config`: hide the incident-report entry when
  `incidents` is false, the self-registration entry when `selfRegistration`
  is false.
- Images: `imageUrl` when present, else the existing placeholder style.
- Loading, empty and error states in the current visual language.
- Back buttons: `router.back()` fails on a deep link; use a helper that falls
  back to a sensible route when `router.canGoBack()` is false.
- Remove mock data files only when nothing imports them.
- Verify: `npx tsc --noEmit`; run web dev + mobile web and do the flow login
  → catálogo → caja/pieza → carrito → apartar → pedidos → cancelar against
  the seeded dev DB.
