# Repartidores y Rutas: dos apartados en el sidebar

Branch: `dev` (AGENTS.md: every commit goes to `dev`, never `main`). Web only (`abasto-web`); the mobile app already handles both kinds of outing on one day.
Conventions: load `/home/onix/.agents/skills/code-organization/SKILL.md` first, then `.agents/skills/ui-sdk/SKILL.md` for UI. UI copy es-MX, code English. `DESIGN.md` covers only /tienda: in the console reuse the existing console components and look.
The working tree has unrelated uncommitted work (README, package.json, `modules/cash`, `modules/counter`, `db/seed/orders*`, deleted `deliveries-panel.tsx`): never edit, revert, format or stage it. Workers never commit.

## Specs

- **S1 Sidebar.** «Repartidores» (`/repartidores`) and «Rutas» (`/rutas`) replace «Repartos» and «Entregas». Visible to owner and managers, as today. User: "deben haber dos apartados en la sidebar, repartidores y rutas".
- **S2 Rider registration, owner only.** User: "en repartidores tendremos su registro, usuario y contrasena para estar en la app que puedan usarla" and "Por ahora solo permite que el dueno registre". One form creates name, optional phone, username and password atomically: any failure (duplicate rider name, taken username, short password) leaves neither rider nor user. Managers are refused by the server and do not see the button. The password is shown once with the existing copy action; afterwards it can only be reset. Managers keep what they have today: viewing the list and handling the app access of an existing rider of their warehouse.
- **S3 Rider list.** Name, phone, state (Activo/Inactivo), app username or «Sin acceso», usual route (`routes.defaultRiderId`, active routes), whether they are out now (either kind of outing). Owner edits name and phone, (de)activates.
- **S4 Rider file.** Opening a rider shows their recent outings of both kinds (newest first, bounded) with date, status and, for sale outings, the cash difference; for deliveries, delivered/failed/pending and cash reported vs expected. Warehouse-scoped authorization.
- **S5 Rutas, three tabs:** «Salidas» (default), «Pedidos», «Recorridos». User: "rutas para cargar los dos tipos de modos de ruta que tenemos, el que es de carga y reparticion a lo largo de una ruta y el que va a entregar pedidos".
- **S6 Salidas.** One list with both kinds, labelled «Venta en ruta» / «Entrega de pedidos»: rider, detail, progress, status, date, actions. Sale rows are what Repartos shows today with every action it has today (view, load note, recharge, edit, settle, cancel, print, prepare next, edit settlement). Delivery rows are confirmed runs of today or later, plus older ones with a pending or unsettled stop; unsettled ones offer «Liquidar entregas». One live map shows both kinds together (positions, paths, progress, last signal), replacing «En ruta ahora» and the Entregas «Mapa» tab.
- **S7 «Nueva salida»** asks the kind. «Venta en ruta» opens the existing assign dialog. «Entrega de pedidos» goes to the Pedidos tab, where ready orders are chosen and assigned. An unavailable kind is disabled with its reason (existing blocked reasons; home delivery turned off).
- **S8 Pedidos** = today's Entregas › Pedidos, unchanged in behavior (day controls, review, ready, assign, correct, settle), including its states: delivery disabled, warehouse without location.
- **S9 Recorridos** = today's Repartos › Rutas, unchanged in behavior; visible copy says «recorrido» instead of «ruta» for the saved path.
- **S10 Old links redirect** keeping their params: `/repartos` → `/rutas`; `/repartos?vista=rutas&ruta=X` → `/rutas?vista=recorridos&ruta=X`; `/entregas?fecha=D` → `/rutas?vista=pedidos&fecha=D`; `/entregas?vista=mapa&run=R` → `/rutas?salida=R`; `almacen` is always kept.
- **S11 No merge of stock or money flows.** `rider_assignments` and `delivery_plan_runs` stay as they are; the union is read-only. A mixed outing is out of scope.

## Tasks

- [x] T1 Repartidores: phone column, registration, list, file, page (S2, S3, S4) · worker · commit: 435fa14, 4b3cfd3
- [x] T2 Rutas: outings read, page with three tabs, live map (S5–S9, S11) · worker · commit: cdcb086
- [x] T3 Navigation, redirects, skeletons, docs copy (S1, S10) · inline · commit: 5b5f45e
- [x] T4 Independent verification and browser check (S1–S11) · verify · commit: n/a

## Log

- L1 (user, 21 dic 2026): "Siento que en el sidebar deben haber dos apartados en la sidebar, repartidores y rutas, en repartidores tendremos su registro, usuario y contrasena para estar en la app que puedan usarla y rutas para cargar los dos tipos de modos de ruta que tenemos, el que es de carga y reparticion a lo largo de una ruta y el que va a entregar pedidos. Que piensas y como lo modelarias comparandolo con lo que tenemos en la app?"
- L2 (assistant proposal, accepted): Repartidores (one-form registration, list, file with phone) and Rutas (Salidas, Pedidos, Recorridos); keep both data models; mixed outing later; Repartos and Entregas leave the sidebar and redirect.
- L3 (user): "Por ahora solo permite que el dueno registre, de lo demas implementa". Supersedes the 20–21 dic placement decisions in `rutas.md` and `entregas.md`.
- L4 (verification): independent verifier on 5b5f45e found D1 (settling refused with home delivery off), D2 (finished future run shown «Programada») and D3 (leftover «ruta» copy); all fixed test-first in the follow-up commit. Browser check done on Tejupilco and Arcelia as owner and manager. Full suite: 3 failures that already exist on 1f79e48 (getWarehouseStock, receiveSupplierOrder, owner dashboard). Native review: full range over budget; the user declined it for the T1 commit.
- L5: road-calculation messages shared with deliveries (`route-planning.ts`) keep «ruta»; load note PDF unchanged.
- L6 (verification): second independent run on dc44ce4 (fix, plus S2 again) found no blockers; its three regression tests were added.
