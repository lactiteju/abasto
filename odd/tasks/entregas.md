# Entregas · pedidos para el día siguiente con ruta óptima (modelo B)

Branch: `feature/rutas` (continues after the Rutas commits). Builds on the
dormant home delivery (`f7001a9`: `order_deliveries`, zones, rider per order,
app checkout, panel in Ventas, `deliveryEnabled` flag) and on Rutas
(`modules/routes`: OSRM provider, multi-route map with colors).
Web follows `src/modules/<feature>/{db,lib,server,services,components,hooks}`;
load `code-organization` first; UI with `ui-sdk` + `DESIGN.md`. Additive
migrations; tests, tsc, lint, build green. UI es-MX, code English.

Decisions (user, 21 dic 2026):
- **Only customers create delivery orders** (store / mobile app). Staff do not
  capture them in this phase.
- **Next-day delivery:** an order placed before the **cutoff** (owner setting,
  default 20:00, warehouse local time) is delivered **tomorrow**; after the
  cutoff, the day after. Stock is held from the moment of ordering (current
  behavior). Customer can cancel until the cutoff.
- **Own sidebar module "Entregas"** (staff console), separate from Repartos.
- **Split among riders: automatic proposal + manual adjust.** Staff pick the
  date and which riders go out; the system proposes which orders each rider
  takes (nearest to the rider's habitual route from Rutas, fallback angular
  sweep from the warehouse), then optimizes each rider's order with OSRM
  `/trip` (round trip). Staff can move an order to another rider → that
  rider's path is recomputed.
- **Mixed outing optional:** confirming a plan creates, per rider, the rider
  load (assignment) with the delivery orders' products; staff may optionally
  add extra free stock to sell on the way (existing assign flow).
- Delivery orders keep their own money flow (paid on delivery via the existing
  collection flow); the free load settles as today.

## T2 — Delivery plan model + automatic proposal (backend) ✅ done

Done: migration `0056_hard_maximus` (additive: `delivery_plans`, `delivery_plan_runs`, `delivery_plan_stops`); services in `deliveries/services/delivery-plans.ts` (`getDeliveryPlan`, `proposePlan`, `moveStop`, `reorderRun`, `confirmPlan`, provider injectable last arg), pure `deliveries/lib/plan-assignment.ts` (nearest habitual path within 2 km, else angular sweep sliced evenly), server fns `deliveries/server/delivery-plans.ts`. `assignRider` split into `assignRiderInTx` (riders) so confirm can add the optional extra load atomically.
**Stock/cash semantics (confirm):** orders keep the stock they already hold (Reservado) and their own cash flow; confirm never copies order lines into an assignment (would double-hold). Per rider with stops it sets `order_deliveries.riderId/assignedAt`, status `En camino`, so the existing `markDelivered` charges the drawer and moves stock as today. A `rider_assignment` (+`run.riderAssignmentId`) exists only when staff pass an extra free load, which holds just that extra stock. Riders with an open assignment are rejected; orders cancelled since the proposal reject the confirm.
Allowed: `abasto-web/src/modules/deliveries/**`, `abasto-web/src/modules/routes/**`, `abasto-web/src/modules/riders/**`, `abasto-web/src/db/schema.ts`, `abasto-web/drizzle/**`, `odd/tasks/entregas.md`.
- Tables (new, in `modules/deliveries/db`): `delivery_plans` (warehouse,
  delivery_date, status Borrador/Confirmado, created_by, timestamps; unique
  warehouse+date) and `delivery_plan_runs` (plan, rider, color from the routes
  palette, rider_assignment_id nullable, geometry/distanceKm/durationMin/
  computedAt) and `delivery_plan_stops` (run, order_delivery (unique), position,
  status Pendiente/Entregado/No entregado, reason, cash_reported_cents,
  marked_at). Additive migration.
- `proposePlan(warehouse, date, riderIds)`: takes the warehouse's Pendiente
  delivery orders for that date (not cancelled), assigns each to a rider:
  (1) nearest to that rider's habitual active route path (`routes.defaultRiderId`,
  point-to-polyline distance), else (2) angular sweep around the warehouse
  balancing stop counts; then per run OSRM `optimize` (round trip, reuse
  `modules/routes/services/routing.ts`) and store order + path. Pure assignment
  helpers unit-tested; provider injectable.
- `moveStop(stopId, toRunId)` recomputes both affected runs; `reorder` within a
  run with `follow`. Draft plans only.
- `confirmPlan`: per run, create the rider assignment (existing
  `assignRider` path) with the sum of the run's order lines as the load is NOT
  correct for stock (order lines are already held) — instead link the run to
  the assignment and keep orders' held stock; the assignment carries only the
  optional extra free load. Set `order_deliveries.riderId` + status per stop.
  Riders already on route are rejected. Document the chosen stock semantics.
- Server fns with authz `warehouse.operate`. Tests with DB setup.

## T3 — Módulo Entregas (UI) ✅ done (visual QA pending: no dev server on :3200)

Done: page `/entregas` (search `almacen`, `fecha`, `run`; sidebar "Entregas" after Repartos) in `deliveries/components/{entregas-page,entregas-workspace,day-controls,runs-panel,run-stops-list}.tsx`, hook `use-delivery-plan.ts`, pure `lib/plan-view.ts` (+tests), overview server fn `entregas-overview` (default date = next delivery date). Reuses `RouteMap` (now accepts per-pin `text`/`color` and a `fitKey`), `ColorDot`, accordion pattern and `WarehouseLocationPicker` (new `onSaved`). `getDeliveryPlan` now also returns `unplannedOrders` and stops carry `cashTenderedCents` (additive). Dev seed: `deliveries/scripts/seed-delivery-demo.ts`.
Deviations: summary shows pedidos + total (no "cajas": plan view has no order lines); extra free load at confirm is not in the UI (hint points to Repartos after confirming; `confirmPlanFn` still accepts `extraLoads`).
Allowed: `abasto-web/src/modules/deliveries/**`, `abasto-web/src/modules/routes/**`, `abasto-web/src/routes/entregas.tsx`, `abasto-web/src/routeTree.gen.ts`, `abasto-web/src/config/navigation.ts`, `abasto-web/src/components/route-skeletons/**`, `docs/qa/entregas/**`, `odd/tasks/entregas.md`.
- Sidebar entry **"Entregas"** (own page `/entregas`, search params `almacen`,
  `fecha` default = next delivery date, `run` selected). Visible to owner and
  warehouse managers; hidden when `deliveryEnabled` is off? → show it but with
  a clear "Activa el reparto a domicilio en Configuración" state.
- Same map-first layout as Rutas (reuse `RouteMap` multi-route + MapLibre
  loader): all runs in their colors + order pins (unassigned/gray), warehouse
  pin. Side panel: date picker, summary (pedidos, cajas, total $), riders
  multi-select → "Proponer reparto"; then accordion per run (color, rider,
  nº paradas, km · min, total a cobrar) listing stops in order (cliente,
  dirección, total, cambio), with move-to-rider (select) and up/down reorder;
  "Confirmar plan" with optional extra load per rider (reuse the existing
  assign load picker if practical, else link to Repartos). Confirmed plan is
  read-only with stop statuses.
- Empty states: no orders for that date; warehouse without coordinates (reuse
  location picker); delivery disabled.
- Responsive (map top on mobile). Pure-lib tests; tsc, lint, build.

## T4 — Seguimiento y cierre (web + API) ✅ done

Done: migration `0057_stop_marks` (stop `mark_id`, `resolution`, `settled_at`; order unique index on stops is now partial, `status <> 'No entregado'`, so a rescheduled order can join a later plan). Services `deliveries/services/stop-marks.ts`: `markStopDelivered`, `markStopFailed`, `settleDeliveredStops`, taking a `StopActor` (`{kind:'staff', actor}` or `{kind:'rider', riderId, userId}` — allowed when `riderId` = run.riderId; riders can only reschedule, cancel is staff only), stop id, client `markId` (idempotent replay) and optional `markedAt` (capped at server time). Pure rules in `lib/stop-marks.ts`. Server fns + UI marks, run summary (entregados/no entregados/pendientes, reportado vs cobrado) in Entregas.
**Cash/stock:** delivered posts through `deliverInTx` as `markDelivered` (customer's tendered or total into the drawer, stock out). Drawer closed → the stop is recorded Entregado with `settledAt` null, order stays Reservado, nothing posted; staff post later with "Cobrar entregas en caja" (`settleDeliveredStops`). Failed: reschedule (order back to Pendiente, no rider, date = max(plan+1, next delivery day)) or cancel (`cancelInTx`, stock released). Order cancelled after confirm → stop No entregado (Pedido cancelado). `markDelivered` from Repartos also closes the stop. QA fixes: rider checkboxes reflect the plan; "Mover a…" is a disabled placeholder.
Allowed: `abasto-web/src/modules/deliveries/**`, `abasto-web/src/modules/riders/**`, `abasto-web/src/modules/orders/**`, `abasto-web/drizzle/**`, `odd/tasks/entregas.md`.
- Stop-level transitions as services (used by web now and by the rider API in
  T6): `markStopDelivered(stop, cashReportedCents?)` (reuses `markDelivered`
  money/stock flow), `markStopFailed(stop, reason)` with reasons (No estaba,
  No quiso, Dirección no encontrada, Otro) → order back to Reservado-pending
  with option "Reprogramar" (next delivery date, back to unplanned pool) or
  "Cancelar y regresar stock". Idempotent by stop + client mark id.
- Orders cancelled after confirm → their stop becomes No entregado (cancelado).
- Close of run: summary per rider (entregados, no entregados, efectivo
  reportado vs cobrado) shown in the confirmed plan in Entregas; staff can mark
  stops from the web too. Tests.

## T4b — Entregas redesign: Pedidos list + Mapa tab (user, 21 dic 2026) ✅ done

Done: migration `0058_tidy_pyro` (`order_deliveries.ready_at/ready_by`). `/entregas?vista=pedidos|mapa`. Pedidos: table + products dialog (photo, qty ↓/remove via `editReservedOrder`, now allowed for delivery orders only while Pendiente and only down/out, fee kept in total, clears Listo) + «Marcar listo»; multi-select → «Asignar a repartidor» (`assignOrdersToRider`: creates/extends the rider's run in a plan born Confirmado, OSRM optimize, orders En camino; `unassignOrder` until the rider's first mark); «Corregir…» overflow reuses `StopMarkForm`; «Liquidar entregas» per rider (`settleRiderDeliveries`). Rider marks never post cash now (staff marks still post if the drawer is open). Mapa: monitoring only (runs, status-colored pins, progress «x de y», reported cash, «Sin señal» until T5). Dev seed: `FRESH=1`.
Deviations: no car icons / location yet (T5); «Sugerir repartidor» skipped; «Liquidar entregas» not yet in Repartos; extra-load link goes to Repartos. Obsolete `entregas-workspace`, `runs-panel`, `run-stops-list`, `run-summary` blanked to `export {}` (delete them).
Allowed: `abasto-web/src/modules/deliveries/**`, `abasto-web/src/modules/orders/**`, `abasto-web/src/modules/counter/**`, `abasto-web/src/modules/riders/**`, `abasto-web/src/modules/routes/**`, `abasto-web/src/routes/entregas.tsx`, `abasto-web/src/routeTree.gen.ts`, `abasto-web/drizzle/**`, `docs/qa/entregas/**`, `odd/tasks/entregas.md`.
User direction replaces the map-first planner UI:
- `/entregas` gets tabs **"Pedidos" | "Mapa"** (same tab pattern as Repartos;
  search param `vista`).
- **Pedidos** = list/table of the date's delivery orders (cliente, dirección,
  productos/cajas, total, estado: Por revisar / Listo / Asignado a X / En
  camino / Entregado / No entregado). Each row has a button that opens our
  usual **products dialog** (find and reuse the existing ones: counter
  `order-view-dialog`, riders `assignment-products-dialog`, products tables
  with photos) showing the ordered products with photo, presentation, qty,
  price, line total. In it staff can **remove a product or lower its qty when
  out of stock** (reuse `orders/services/order-edit.ts` rules: release stock,
  recompute total incl. delivery fee, keep frozen prices) so the charge is
  exact, then **"Marcar listo"** (new order-delivery flag `readyAt/readyBy`).
  Customer sees the updated total in the app.
- Multi-select ready orders → **"Asignar a repartidor"** dialog: choose rider
  (only free riders), optional extra load note/link; this creates or extends
  that rider's run for the date (T2 model), computes the optimal route with
  OSRM and confirms it (orders → En camino with that rider). Unassign/move
  allowed until the rider starts (first mark). The auto-proposal stays as an
  optional "Sugerir repartidor" helper only if cheap; not required.
- **Mapa** tab = monitoring only (no manual marking): all runs in colors,
  **car icons** for riders at their latest position (from T5 `rider_locations`;
  until then show "Sin señal" and place nothing), numbered stops colored by
  status, side panel per rider: progress "5 de 12", efectivo reportado, última
  señal "hace 2 min", stale >10 min warning; click rider → focus their run.
- Web no longer offers per-stop marking in the main UI (rider does it from
  the phone). Keep the T4 services; keep a staff fallback only in an overflow
  "Corregir" menu on the Pedidos row for exceptions.
- **Money:** rider marks never post cash; cash + stock post when the rider
  returns, via "Liquidar entregas" per rider (reuse `settleDeliveredStops`,
  drawer must be open) shown in the Pedidos tab and in Repartos when the rider
  has delivery stops. Update T4 behavior accordingly (delivered marks from a
  rider actor always defer posting).

## T5 — Rider accounts + rider mobile API ✅ done

Done: migration `0059_parched_silver_sable` (additive: user role `rider`, `riders.user_id` unique, `route_point_visits`, `rider_locations`). Services `riders/services/{rider-access,rider-outing}.ts`; web: «Acceso a la app» in the riders catalog (owner; service also allows the warehouse manager via `warehouse.manage`). Dev login: `rosa` / `abasto-2026` (`riders/scripts/seed-rider-access.ts`).
**Auth model:** same better-auth session as the store (cookie/expo). Role `rider` ↔ `riders.id`. `requireRider` (via `riderHandler`) rejects customers/staff (401); `requireCustomer` and `requireActor` reject riders (401/403). Inactive rider or disabled user → 403.
**Endpoints** (`/api/mobile/v1`, contracts `rider*` in `@abasto/store-contracts`; `features.riderApp` = true in `GET config`): `GET rider/me`; `GET rider/today` (model A open assignment + route path/points/visits; model B confirmed runs of today + older ones with pending stops, `active`); `POST rider/stops/:id/mark` (Entregado + cashReportedCents | No entregado + reason/note; `markId` idempotent, `markedAt` capped at server time; riders only reschedule and never post cash); `POST rider/points/:id/visit` (idempotent, one-way); `POST rider/location` (1–100 fixes, 409 without an active outing, 7-day retention cleaned on insert). Rate limits per rider: 120 marks/min, 30 location posts/min (in-memory).
Not in the list: `GET /me` stays customer-only; the app tells the profile by trying `rider/me`. Mobile `noFeatures` in `use-app-config.ts` needs `riderApp` (T6).
Allowed: `abasto-web/src/modules/riders/**`, `abasto-web/src/modules/access/**`, `abasto-web/src/modules/deliveries/**`, `abasto-web/src/modules/routes/**`, `abasto-web/src/modules/store/server/**`, `abasto-web/src/routes/api/**`, `abasto-web/src/db/**`, `abasto-web/drizzle/**`, `packages/store-contracts/**`, `odd/tasks/entregas.md`.
- Riders can get a login (owner/manager creates username + password from the
  riders catalog in Repartos, like customer store access; reuse better-auth
  and the existing mobile auth). Role `rider` linked to `riders.id`.
- `/api/mobile/v1/rider/*` (contracts in `@abasto/store-contracts`):
  `GET today` → active outing (model A: assignment + its route path/points with
  colors; model B: confirmed run stops in order with customer, address, phone,
  total, cash tendered, status, path), `POST stops/:id/mark` (delivered with
  cash / failed with reason; idempotency key; accepts `markedAt` from offline
  queue), `POST points/:id/visit` (model A route point visited, new table),
  `POST location` (batch of {lat,lng,accuracy,recordedAt}; only while an outing
  is active; table `rider_locations`, keep latest per rider + 7-day history).
  Rider auth required; a rider only sees their own outing. Rate limits sane.
- `GET config` exposes `features.riderApp`.
- Tests for authz, idempotency, offline timestamps.

## T6 — Mobile rider view ✅ done (QA in Expo web; native needs an EAS dev build)

Done: module `abasto-mobile/src/modules/rider/{lib,services,hooks,components,pages}`, expo-router group `src/app/(rider)/ruta.tsx`. Role detection: after login (and on launch) `GET rider/me`: 200 → `(rider)` group, 401 → customer app unchanged (root `Stack.Protected` guards; last role cached in MMKV so a rider opens offline; push registration and customer taps only for customers). Screen: full map (path, own position, numbered pins by state), bottom card for the next stop (Llamar, Google Maps, Waze, «Paga con $X → cambio $Y», Entregado with cash prefilled to the total and the change, No entregado with reason/«Otro» note), «Lista» of stops, progress «x de y», model A points with «Visitado». Offline queue (zustand+MMKV, `markId` idempotent, `markedAt`, retry on reconnect/foreground/20 s, «Pendiente de enviar» badge; refused marks are dropped with a message). Location: `expo-task-manager` background task + Android foreground-service notification, only while `today.active`, 30 s/100 m, batched uploader with an MMKV buffer (cap 1000, 409 clears it); web skips the background task and uploads from the foreground `watchPosition`. Map: `@maplibre/maplibre-react-native` (`rider-map.tsx`) and `maplibre-gl` (`rider-map.web.tsx`, worker copied to `public/` by `scripts/copy-maplibre-worker.js`, run by `bun run web`/`dev:metro`), same style (`EXPO_PUBLIC_MAPTILER_KEY`, OSM raster fallback). Also fixed `noFeatures.riderApp`. Deps: `@maplibre/maplibre-react-native`, `expo-task-manager`, `maplibre-gl`. Tests: `bun run test` (pure libs). QA screenshots in `docs/qa/rider-app/`.
**EAS dev build (not run):** `cd abasto-mobile && bunx eas-cli login`, then `bunx eas-cli build --profile development --platform android` (profile added to `eas.json`; iOS needs an Apple developer account/device registration), install the APK, then `bunx expo start --dev-client` (set `EXPO_PUBLIC_API_URL` to the reachable web URL and `EXPO_PUBLIC_MAPTILER_KEY`). Locally instead: `bunx expo prebuild` + `bunx expo run:android`. Expo Go cannot run MapLibre or background location. Grant «Permitir siempre» for background tracking.
Deviations/risks: native screens untested on a device; customer-app visual QA not done (the dev customer's password is unknown); location permission "always" is requested at outing start, not onboarding; sign-out is blocked while marks are pending.
Allowed: `abasto-mobile/**`, `packages/store-contracts/**`, `bun.lock`, `odd/tasks/entregas.md`.
- Keep the customer app intact; after login, rider role routes to a rider
  stack (expo-router group). Minimal Uber-like screen: full map with path,
  own position, stops/points numbered; bottom sheet with next stop card
  (cliente, dirección, total, "Paga con $X → cambio $Y", Llamar, Navegar →
  Google Maps/Waze deep link), actions Entregado (+ cash input prefilled with
  total) / No entregado (reason); list of all stops; progress "5 de 12".
  Model A: route points with "Visitado" toggle.
- Map: MapLibre React Native (`@maplibre/maplibre-react-native`) on native,
  `maplibre-gl` on web via a `.web.tsx` split so it can be QA'd in Expo web.
  Same tile style as web (MapTiler key via env, OSM raster fallback dev).
- Offline queue (AsyncStorage/SQLite already used?) for marks and visits with
  retry; UI shows "Pendiente de enviar".
- Background location (expo-location + expo-task-manager) only during an
  active outing; foreground service notification on Android; config plugin
  entries in app.json (permissions texts in Spanish). Batched upload.
- No EAS build is run (needs credentials); document the dev-build steps.

## T7 — Live tracking in web ✅ done (visual QA pending: gentle-browser app not running)

Done: `riders/services/rider-live.ts` (`getLivePositions` = `latestRiderLocations` + heading from earlier fixes; `listLiveRoutes` for model A), server fns `riders/server/rider-live.ts`, hooks `use-rider-live.ts` (15 s `refetchInterval`, not in background tabs), pure `lib/live-position.ts`, `deliveries/lib/live-view.ts`, `riders/lib/live-routes.ts`. `RouteMap` takes `riders` (car pill with initials, heading arrow, «hace N min», gray + «!» when stale >10 min); Entregas Mapa tab polls plan and positions, side panel shows última señal / «Sin señal» / stale warning. Repartos: «En ruta ahora» map (model A routes + cars + visited progress) and «Liquidar entregas» strip (`UnsettledDeliveries`, shared with Pedidos). Assign dialog disables riders whose run already has marks. Locations accepted 30 min after the last mark. «Acceso a la app» shown to warehouse managers (`canGrantRiderAccess`; catalog read-only otherwise).
Not done: screenshots `docs/qa/entregas/t7-*.png` (browser app unavailable). Demo: 3 fixes for `rosa` posted to dev (accepted via grace window).
Allowed: `abasto-web/src/modules/deliveries/**`, `abasto-web/src/modules/routes/**`, `abasto-web/src/modules/riders/**`, `odd/tasks/entregas.md`.
- Entregas (confirmed plan) and Repartos (Rutas tab / assignments) show each
  rider's latest position (pin with initials + "hace 2 min"), stop statuses
  live; polling every 15 s with TanStack Query (no websockets yet); stale
  (>10 min) indicator.

Carry-overs from T4b into T7: "Liquidar entregas" also inside Repartos for a
rider with delivery stops; hide (or disable with reason) riders whose run
already started in the assign dialog. From T5: accept locations for a 30 min
grace window after the outing's last mark (offline tail); show "Acceso a la
app" in the riders catalog to warehouse managers too (service already allows).

## T8 — Venta en el camino (model A) ✅ done (Expo web QA pending: :8081 was down)

> QA fix: `flushSaleQueue`/`flushMarkQueue` reset `flushing` in a `finally` that ran before the assignment on an empty queue, leaving a settled promise cached so later flushes never sent; now reset via `.finally()`. Cobro/entrega cash inputs get `min-w-0 outline-none` (no double focus border). Verified in Expo web: sale POSTed on confirm.

Done: migration `0060_loud_meggan` (additive: `rider_sales`, `rider_sale_lines`); services `riders/services/rider-sales.ts` (`getRiderLoad`, `listRiderCustomers`, `createRiderSale`, `listRiderSales`, `listAssignmentSales`), pure `riders/lib/rider-sales.ts`; endpoints `GET rider/load`, `GET rider/customers?q=` (with the customer's rules so the phone prices offline), `POST rider/sales` (idempotent `saleId`, `soldAt` capped), `GET rider/sales` (today); contracts `rider*Sale*/Load/Customers`. Mobile: «Vender» (model A only) → customer/Público general → products with photo and steppers capped by remaining (across presentations) → cash/change → confirm, through its own persisted queue (`sale-queue`, retry, «Pendiente de enviar»), «Ventas de hoy» list. Web: `AssignmentDetail.sales`, shown in the products dialog; settle dialog prefilled.
**Semantics:** a sale is only a declaration on the open assignment: no cash, no stock. Price frozen at sale time (route list price, then customer rules). Settlement is unchanged and still the only place cash/stock post: prefill sets «Regresó» = assigned − declared sold and «Dinero entregado» = Σ sale totals; expected stays at the allocation's frozen route prices, so a customer discount shows as a difference; staff can edit everything. Dev: `riders/scripts/seed-rider-sales-demo.ts`.
Deviations/risks: sales are in presentations (piece/box); mobile UI not seen in Expo web (server down, not started per instructions) — API exercised with curl; web screenshots `docs/qa/rider-app/t8-web-*.png`.
Allowed: `abasto-web/src/modules/riders/**`, `abasto-web/src/modules/store/server/**`, `abasto-web/drizzle/**`, `packages/store-contracts/**`, `abasto-mobile/**`, `odd/tasks/entregas.md`.
- Rider records a sale from their load: customer (existing customers of the
  warehouse, or "Público general"), products from the load with remaining
  qty, customer's price rules (reuse pricing), cash. Stored as rider sales
  linked to the assignment; settlement prefill uses them (sold quantities and
  expected cash). Offline queue like T6. Web shows the sales in the
  assignment detail.

## T9 — Dev seed for an end-to-end app test (user, 21 dic 2026) ✅ done

Done: `db:seed` now ends with `seedDeliveryDemo` (`db/seed/delivery-demo{,-data}.ts`, real services, find-or-create): delivery on, coordinates + rings (Tejupilco 18.906,-100.152; Arcelia 18.287,-100.286), 14 customers with store login + pin, riders `rosa`/`juan` (Tejupilco) and `pedro` (Arcelia) with app login and a habitual route (path via OSRM when `OSRM_URL` is set, else skipped with a note), 7 pending delivery orders; prints every login. `bun run db:seed:delivery [Warehouse]` adds only this to a non-empty DB (idempotent; `Centro` = Tejupilco profile). Helpers: `dev:advance-delivery` (`deliveries/scripts/advance-delivery-day.ts`, merges into today's plan), `e2e:entregas` (`deliveries/scripts/e2e-flow.ts`, HTTP + services; passed on :3200). Guide: `docs/e2e-entregas.md`.
Deviations: warehouses keep the seed's names Tejupilco/Arcelia (no "Centro"); the main seed still refuses a non-empty DB (that is its idempotency), so existing DBs use `db:seed:delivery`; no rider load is pre-assigned (it would block model B assignments); `seed-rider-sales-demo.ts` now picks the rider by `RIDER` username (default `juan`).
Allowed: `abasto-web/src/db/seed/**`, `abasto-web/src/modules/deliveries/scripts/**`, `abasto-web/src/modules/riders/scripts/**`, `abasto-web/package.json`, `abasto-web/README.md`, `docs/e2e-entregas.md`, `odd/tasks/entregas.md`.
The dev seed (`bun run db:seed`, `src/db/seed/seed.ts`, development only, uses
`defaultSeedPassword`) must leave the DB ready to test the whole flow from the
apps without manual setup:
- Warehouses with coordinates (Centro at Tejupilco 18.906,-100.152; others at
  real nearby towns, e.g. Arcelia 18.287,-100.286), delivery enabled with
  rings, cutoff 20:00.
- Customers with **store/app access** (username + password) and a delivery
  address/pin each, spread around their warehouse (Tejupilco, Luvianos,
  Temascaltepec, Amatepec, San Simón…), enough to place several orders.
- Enough stock in Centro for those orders (and a load for riders).
- Riders per warehouse, at least 2 in Centro with **app logins**
  (e.g. `rosa`, `juan`), each with a habitual route with points and a
  computed path when OSRM is reachable (skip the path gracefully otherwise).
- Idempotent (re-running does not duplicate) and kept out of production seed.
- Print a summary table at the end: every login (role, user, password,
  warehouse) for web console, customer app and rider app.
- `docs/e2e-entregas.md`: short step-by-step guide (Spanish) for the manual
  E2E: customer orders in the app before cutoff → staff reviews/adjusts/
  ready in Entregas → assigns rider → (for testing "today") how to make the
  rider see tomorrow's run (document the date rule; add a dev-only helper
  script `deliveries/scripts/advance-delivery-day.ts` that moves a date's
  plan/orders to today) → rider marks delivered/cash in the app → staff
  Liquidar entregas → checks cash/stock. Also the model A path (load + route
  + sell on the way + settle).
- Automated proof: a bun test or script `deliveries/scripts/e2e-flow.ts`
  that runs the flow through the real HTTP endpoints against a running dev
  server (customer login → quote → place delivery order; staff server fns
  or services for ready/assign; rider login → today → mark delivered; settle)
  and asserts final states (order closed, cash movement, stock moved).

## T10 — UI walkthrough of the E2E flow through the real apps ✅ done
Allowed: `abasto-web/src/modules/**`, `abasto-web/src/routes/**`, `abasto-mobile/src/**`, `docs/qa/e2e/**`, `odd/tasks/entregas.md`.
API E2E (`bun run e2e:entregas`) passed on the fresh seed. Now repeat the
flow by clicking through the UIs (headless Chromium), fix any defect found,
and leave screenshots: customer app order → web Entregas review/ready/assign
→ advance day → rider app deliver + cash → web Mapa shows progress →
Liquidar entregas → customer app sees Entregado. Then model A: Repartos load
with route → rider app sees route, visits a point, sells → web settle
prefilled.

Result (21 dic 2026): both models walked through headless Chromium (screens in `docs/qa/e2e/`, 01–39). Defects found/fixed:
- Entregas opened on tomorrow even while today's outing was open (rider's progress/Liquidar hidden): opens on today while an outing of today is open (`entregasOpeningDate`, `entregas-overview.ts`, tested).
- Order confirmation in the customer app said "Recógelo en el almacén" / "Apartado en…" for delivery orders: copy by mode (`confirmationLead/Badge` in `shared/order-labels.ts`, tested).
- Tracking step "Entregado" kept future tense after delivery (`deliveredStepDetail`, tested).
- Home banner promised "hoy mismo" before 1 PM, contradicting the next-day/cutoff rule: reworded.
- Repartos showed "Ruta Ruta Poniente y Sur" (`routeLabel`, tested).
- Guide: assigned orders show _Asignado_, not _En camino_.
Open: Metro (:8081) stopped serving file changes, so the 3 mobile copy fixes are verified by jest/tsc only, not in the UI; the legacy "Repartos a domicilio" panel in Ventas still lets staff mark orders En camino/assign without Entregas' ready step.

Decisions — rider profile in the mobile app (user, 21 dic 2026):
- **Same mobile app, view by role.** Riders get their own login (owner creates
  it, like customer store access); a rider session sees only the rider view.
- **Uber-like minimal view** for both outings (Rutas model A and Entregas
  model B): map with the day's path and own position, next-stop card, "Navegar"
  hands off to Google Maps/Waze, per-order actions Entregado / Cobré $X (change
  vs cash tendered) / No entregado + motivo.
- **Live tracking in background during an active outing** (expo-location +
  task manager, "always" permission, Android foreground-service notification),
  ~30 s / ~100 m; stops when the outing ends. Web shows live positions and
  stop states (Entregas and Repartos).
- **Offline-first marks:** status/cash marks queue on the phone and sync when
  signal returns (Tierra Caliente coverage).
- Reported cash is the rider's declaration; money enters the till at the
  warehouse settlement as today; web compares reported vs settled.
- **Ruta normal (model A): everything** — path, progress and location, mark
  route points visited, **and record sales on the way** from the rider's load
  (mobile selling; settles at night against the load).
- Native map: MapLibre React Native with the same tiles as web; background
  location and MapLibre need an EAS development build (no Expo Go).
  `expo-location` is already installed; there is an `eas.json`.

## T1 — Delivery date + cutoff (backend, settings, app) ✅ done

Done: migration `0055_square_invisible_woman` (`order_deliveries.delivery_date` backfilled created_at+1 in America/Mexico_City, `order_settings.delivery_cutoff` default 20:00); helper `deliveries/lib/delivery-date.ts`; server-decided date, quote returns `deliveryDate`+`cutoff`, order delivery carries `deliveryDate`+`cancelableUntil`; customer cancel closes at the cutoff before delivery (staff unaffected); settings field, panel and order detail show the date; app shows the date/cutoff hint and hides cancel after the window.
Allowed: `abasto-web/src/modules/deliveries/**`, `abasto-web/src/modules/orders/**`, `abasto-web/src/modules/store/**`, `abasto-web/src/modules/access/components/settings-page.tsx`, `abasto-web/src/modules/counter/**`, `abasto-web/drizzle/**`, `packages/store-contracts/**`, `abasto-mobile/src/**`, `odd/tasks/entregas.md`.
- `order_deliveries.delivery_date` (date, NOT NULL after backfill: existing
  rows = created_at date + 1 in warehouse local time, America/Mexico_City)
  and an owner setting `delivery_cutoff` (time, default 20:00) next to
  `deliveryEnabled`. Pure helper `deliveryDateFor(now, cutoff, tz)`: before
  cutoff → tomorrow, else day after; injectable clock (`orders/services/clock`).
- Placing a delivery order stores the computed date (server decides; the
  client never sends it). Quote endpoint returns the date so the app can show
  it before confirming. Cancelling a delivery order by the customer is allowed
  only until the cutoff of the day before `delivery_date`.
- Contracts (`@abasto/store-contracts`) carry `deliveryDate` (ISO date).
- Mobile app (keep current UI/structure): checkout shows "Te llega el
  miércoles 23 de diciembre" (es-MX, relative "mañana" when tomorrow) and the
  cutoff hint ("Pide antes de las 8:00 p.m. para recibir mañana"); Mis pedidos
  and order detail show the delivery date; cancel button hidden after cutoff.
- Web: settings field for the cutoff (owner); counter/deliveries panel and
  order detail show the delivery date.
- Tests: helper (before/after cutoff, midnight, timezone), service (stored
  date, cancel window), contracts; tsc in web, mobile and packages; build.
