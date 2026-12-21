# Rutas · Fase 1 (modelo A: venta en ruta)

Branch: `feature/rutas` (from `dev`). Web only (`abasto-web`); mobile later.
Web follows its module layout (`src/modules/<feature>/{db,lib,server,services,components,hooks}`)
— load the `code-organization` skill first; for UI load the `ui-sdk` skill and read
`abasto-web/node_modules/@ui-sdk/react/docs/llms.txt`. Migrations are additive
(`drizzle-kit generate`), safe on production-like data. Every task ships with
tests, `tsc` clean, lint clean. UI copy es-MX, code in English.

Decisions (user, 20 dic 2026):
- A route is **a warehouse + a list of points** (lat/lng + optional label) the
  rider must pass by. No customer stops. The system computes the fastest order
  and draws the road path.
- **Round trip:** starts and ends at the route's warehouse.
- **Order:** system optimizes; user can drag to reorder, then the path is
  recomputed keeping the user's order.
- **Routing engine:** self-hosted **OSRM** (car profile, MLD) in
  `abasto-web/docker-compose.yml`, map = **Estado de México + Guerrero**
  (download.openstreetmap.fr `state_of_mexico.osm.pbf` + `guerrero.osm.pbf`,
  merged). Preprocessing can run on a dev machine; server only runs
  `osrm-routed`. Map data files are never committed.
- Computed path is **stored** (geometry, km, minutes, computedAt) so map and
  future mobile app never recompute on view.
- **Map tiles:** MapLibre GL + MapTiler (`VITE_MAPTILER_KEY`); without a key the
  editor falls back to a basic style so it still works in dev.
- **Link:** choosing a route when assigning a rider load; shown on the load note.
- **Placement (user, 20 dic 2026):** Rutas lives **inside the Repartos module**
  (`/repartos`), not as its own sidebar entry or page. UI components stay in
  `modules/routes`; the Repartos page mounts them (T4).

## T1 — OSRM service + routing client  ✅ done (script not run; tests+tsc+lint green)
Allowed: `abasto-web/docker-compose.yml`, `abasto-web/scripts/**`, `abasto-web/src/env.ts`, `abasto-web/src/modules/routes/**`, `abasto-web/README.md`, `abasto-web/.gitignore`, `.gitignore`, `odd/tasks/rutas.md`.
- `scripts/osrm-prepare.sh`: download both pbf, merge (osmium via docker or
  equivalent), `osrm-extract -p car.lua`, `osrm-partition`, `osrm-customize`
  into a git-ignored data dir. Idempotent; documented in README.
- `osrm` service in docker-compose running `osrm-routed --algorithm mld` on that
  data dir (profile so it does not break `db:up` when data is missing).
- `OSRM_URL` server env var (optional; routing fails with a clear error when absent).
- `modules/routes/services/routing.ts`: `RoutingProvider` interface +
  OSRM implementation: `optimize(start, points)` via `/trip`
  (`source=first&roundtrip=true`, geometries geojson) returning order, geometry,
  distance, duration; `follow(start, orderedPoints)` via `/route` with return to
  start. Timeouts, non-Ok codes mapped to typed errors. Tests with mocked fetch.

## T2 — Schema + services  ✅ done (migration 0053_lame_sphinx; tests+tsc+lint green; server fns in `modules/routes/server/routes.ts`, provider injectable as last arg of `optimizeRoute`/`recomputeInOrder`)
Allowed: `abasto-web/src/modules/routes/**`, `abasto-web/src/modules/riders/db/schema.ts`, `abasto-web/src/db/schema.ts`, `abasto-web/drizzle/**`, `odd/tasks/rutas.md`.
- `routes` (name, warehouse, default rider nullable, active, geometry jsonb,
  distanceKm, durationMin, computedAt, timestamps), `route_points`
  (route, position, lat, lng, label). `rider_assignments.route_id` nullable.
- Services: CRUD, save points, optimize, recompute in manual order; authz as
  other staff modules (owner / warehouse manager).

## T3 — Módulo Rutas (UI)  ✅ done (tsc+lint+tests+build green; scope changed: no sidebar/page — lives in Repartos as a tab; `RoutesSection`, `RouteEditor`, `RouteMapPreview` in `modules/routes/components`, mounting happens in T4; `maplibre-gl` added, optional `VITE_MAPTILER_KEY`)
Allowed: `abasto-web/src/modules/routes/**`, `abasto-web/src/routes/rutas.tsx`, sidebar/nav files, `abasto-web/package.json`, `bun.lock`, `odd/tasks/rutas.md`.
- Sidebar entry "Rutas"; list by selected warehouse; editor with MapLibre:
  click to add point, label, drag list to reorder, delete; "Optimizar" and
  path/km/min summary.

## T5 — Usability fixes from browser review  ✅ done (picker in editor when warehouse has no location via warehouses/services/warehouse-location.ts + setWarehouseLocationFn; header "Nueva ruta" hidden when list empty)
Allowed: `abasto-web/src/modules/routes/**`, `abasto-web/src/modules/warehouses/**`, `abasto-web/src/modules/deliveries/services/**`, `odd/tasks/rutas.md`.
- Warehouse without coordinates is a dead end today (the only place to set them
  is the dormant delivery settings). In the route editor, when the warehouse
  has no location, show the map and let the user place it: "Marca en el mapa
  dónde está el almacén" → click → confirm "Guardar ubicación" (owner or that
  warehouse's manager; reuse the existing warehouse-coordinates update if one
  exists, else add a small service). Then the normal editor continues.
- Empty list: hide the header "Nueva ruta" button while the empty state with
  its own CTA is shown (avoid duplicate primary actions).

## T8 — Map-first Rutas view with colored routes  ◐ implemented (migration 0054_marvelous_the_enforcers; tsc+lint+tests+build green; browser proof partial: single-route overview, expanded route and new-route form screenshots in docs/qa/rutas/t8-*.png; two-route overview, mobile and orange-path-after-optimize NOT captured — dev server was killed externally and the tab was hidden, so re-check those)
Allowed: `abasto-web/src/modules/routes/**`, `abasto-web/drizzle/**`, `abasto-web/src/modules/riders/components/repartos-page.tsx`, `abasto-web/src/routes/repartos.tsx`, `docs/qa/rutas/**`, `odd/tasks/rutas.md`.
User (20 dic 2026): the editor layout (big map + side panel) must be the
**main view of the Rutas tab**, replacing the card list + separate editor.
- Map shows **all routes of the warehouse at once**, each in **its own color**;
  the selected one is emphasized (thicker, on top, its numbered markers); the
  others are thinner/semi-transparent without numbered markers. Warehouse pin
  always visible. Fit bounds to everything on open.
- Side panel = list of routes as an accordion: color swatch, name, km · min
  (or "Sin calcular"), repartidor habitual. Expanding a route selects it and
  shows its points (same point editing as today: label, reorder, delete,
  click-to-add on map, drag markers) plus its actions (Guardar, Optimizar,
  Recalcular en este orden, rename/repartidor/color, archivar). Only one
  expanded at a time; unsaved-changes guard when switching.
- **"Nueva ruta" inline** in the panel (name + color, repartidor optional), no
  separate page; the new route is selected and ready for clicks on the map.
- **Color:** new `routes.color` column (additive migration, default assigned
  for existing rows), chosen from a fixed accessible palette (~8 swatches that
  read well on the map); new routes get the next unused color by default.
- `ruta` search param keeps the selected route (back button works). Warehouse
  location picker stays as the state when the warehouse has no coordinates.
- Mobile: map on top (~50vh), panel below.

## T7 — Path line not drawn on the map  ✅ done (root cause: maplibre-gl worker URL 504 in Vite dev pre-bundle → source never loaded; fixed via `lib/load-maplibre.ts` setWorkerUrl with `?worker&url`. Also fixed OSRM `?&` query in routing.ts with URLSearchParams + exact-URL tests)
Allowed: `abasto-web/src/modules/routes/**`, `docs/qa/rutas/**`, `odd/tasks/rutas.md`.
User screenshot: markers show and the chip says "253.7 km · 5 h 12 min" (DB has
the LineString), but no line (neither the purple line nor the white casing) is
visible in the editor. Find the root cause in `route-map.tsx`, fix, and prove it
in the browser with a screenshot; also check `RouteMapPreview`.

## T6 — Visual QA with screenshots (read-only)
Drive http://localhost:3200 (dev server already running with OSRM_URL; OSRM on
127.0.0.1:55500) with `gentle-browser`, login dueno@abasto.local / abasto-2026,
and save screenshots to `docs/qa/rutas/`: warehouse location picker (Centro has
no coords), editor with points, optimized route with path, mobile width,
assign dialog with Ruta select, assignment detail with map preview. Report
usability defects with evidence; fix nothing.

## T4 — Link to rider loads  ✅ done (tsc+lint+tests+build green; Rutas tab in /repartos via `vista=rutas&ruta=<id>`; assign dialog route select defaulting to rider's usual route; route on row, detail map and load note PDF; editor Optimizar/Recalcular save first)
Allowed: `abasto-web/src/modules/riders/**`, `abasto-web/src/modules/routes/**`, `odd/tasks/rutas.md`.
- Route select in the assign dialog (defaults to the rider's route); shown on
  the assignment and the load note PDF.
