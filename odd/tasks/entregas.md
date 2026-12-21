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
