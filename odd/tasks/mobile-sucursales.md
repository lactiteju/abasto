# Sucursales del cliente (mobile + web)

A store customer manages their own branches from Cuenta: name, address, map pin, exterior photo and hours, and sees the nearest warehouse.
Branch: feature/rutas. High risk item 1 (migration that backfills stored data) and item 2 (customer-owned data and uploads).

## Specs
- S1 (user): "un usuario puede tener varias sucursales, pone direccion y apunta en el mapa la direcccion donde esta".
- S2 (user): "Puede modoficar la foto exterior, nombre direccion y estas cosas".
- S3 (user): "tambien que almacen tiene cerca".
- S4 (design, data): table `customer_branches` in `abasto-web/src/modules/customers/db/schema.ts`: id, customer_id (FK, cascade, indexed), name, address, hours (default ''), latitude/longitude (double precision, nullable; check: both null or both in range, like `warehouses`), photo_key (nullable), position (int), created_at. The migration backfills one branch per non-blank entry of `customers.addresses`, in order: name = the customer's name when it is the only one, else "Sucursal N"; no pin; photo_key = the facade photo of the approved registration whose address equals it, or of the only address. No existing row or column is dropped or rewritten.
- S5 (design, staff): branches are the source of truth. `customers.addresses` stays as their mirror (addresses in position order), always written in the same transaction, so existing staff screens keep working. When staff save the addresses textarea, unchanged addresses keep their branch as is; leftover changed ones pair in order and keep name, hours and photo but lose the pin (it no longer matches); extra lines create branches ("Sucursal N"); missing lines remove theirs. The form sends addresses only when staff changed them, and a save based on addresses the customer changed meanwhile answers 409 and changes nothing. Registration approval creates the branch with the facade photo. Dev, delivery-demo and prod seeds create branches too.
- S6 (design, API), customer session only, contract in `packages/store-contracts`: `GET branches` -> branchesSchema; `POST branches` (branchFieldsSchema) -> branchSchema; `POST branches/:branchId` (branchFieldsSchema, full replace) -> branchSchema; `DELETE branches/:branchId` -> okSchema; `POST branches/:branchId/photo` (multipart `photo`, same limits as the registration photo) -> branchSchema. Another customer's branch, or an unknown or malformed id, answers 404 and changes nothing. At most `maxBranches`; one more answers 409. Orders keep their own copied address: editing or removing a branch never changes an order.
- S7 (design, API): `nearestWarehouse` = closest warehouse with coordinates by straight line (`distanceKm`), null without a pin or without located warehouses. `GET warehouses` also returns each warehouse's `point` (null when not located), only to center the map.
- S8 (design, photos): keys `branches/<uuid>.<ext>`. Replacing a photo or deleting a branch deletes the old object only when its key starts with `branches/` (registration photos belong to the request) and only after the database change commits; a failed database write deletes the just-uploaded object.
- S9 (design, me): `me` loses `locations` (added one commit ago, never released) and keeps contact and phone.
- S10 (design, app): Cuenta section "Mis sucursales": the existing photo cards (one full width, several sideways) fed by `GET branches`, showing name, address, hours when set, and "Almacén más cercano: X · N km" or "Marca su punto en el mapa" when there is no pin. A card opens `/sucursal?branchId=`; "Agregar sucursal" opens `/sucursal`. Loading, error with retry and an empty state.
- S11 (design, app): `/sucursal` form: exterior photo (choose or change), Nombre, Dirección, Horario (optional), and the map: the pin stays fixed at the center and the map moves under it; "Usar mi ubicación actual" recenters; starts on the saved pin, else the selected warehouse's point, else a wide view of Mexico. The pin is set only by an explicit confirmation ("Fijar aquí"), never by just opening the form. Changing the address does not move the pin. Save shows pending and errors; if the photo fails after the data was saved, the screen says so and lets the user retry without creating a duplicate. "Eliminar sucursal" asks for inline confirmation. Works on native (maplibre-react-native) and web (maplibre-gl) following `modules/rider/components/rider-map*.tsx`.
- S12 (design, web): the customer detail dialog lists branches with photo, name, address, hours, and a link to the point in a map when it has one.

## Tasks
- [x] T1 (S6,S7,S9) Contract in packages/store-contracts. inline.
- [x] T2 (S4-S9,S12) Web: table, migration, services, endpoints, staff sync, seeds, detail dialog. delegated (context backstop).
- [x] T3 (S10,S11) Mobile: section, form, map picker. delegated (context backstop, parallel with T2).
- [x] T4 Migrate the local dev database, check end to end in the browser, independent verification and review.

## Log
- L1 (user, verbatim): "Pues si, un usuario puede tener varias sucursales, pone direccion y apunta en el mapa la direcccion donde esta. Puede modoficar la foto exterior, nombre direccion y estas cosas, tambien que almacen tiene cerca."
- L2 (earlier, verbatim): "Y la informacion de los locales y las fotitos de estos? Si me gustaba"
- Decision: the parent had proposed that only the warehouse edits addresses; L1 overrides it, the customer edits them.
- Not in scope, to offer: choosing a saved branch at checkout.
- Commits: see `git log -- odd/tasks/mobile-sucursales.md` range; split into data, generated snapshot, API and app so each can be reviewed.
- Evidence: customers suite 85 pass; before the stale-save guard, customers+store+registrations+db 217 pass; mobile jest 55 pass; tsc clean. Local dev database migrated (0062). Browser at 390 px: create with pin, edit, map moved without fixing keeps the pin, delete, nearest warehouse.
- Gaps: this machine has no image storage configured, so a real upload was only seen failing (data kept, retry offered); native map drag not tried on a phone. A create whose answer is lost can be repeated by the customer.
- Independent verification: 11 of 12 specs met; two defects fixed afterwards: a line break in a registration address became a false branch (now one line on approval and in the staff form, with tests), and "Fijar aquí" could save the previous center while the map moved (now disabled until it stops, checked in the browser).
- After the fixes: customers+store+registrations+db 221 pass; mobile jest 55 pass; tsc clean on both.
- Advisory kept: the 20-branch limit does not apply to the staff textarea.
- Native review: too large as a whole; the data slice was offered and the user declined it. Staff dialog seen in the browser.
