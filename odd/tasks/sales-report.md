# Reporte de ventas configurable (Reportes → "Ventas")

Problem (client, 29 nov): in Reportes, the "Descargar PDF" menu needs a
"Ventas" option that opens a filter form (fecha inicial/final, agencia =
almacén, cliente, proveedor) with Cancelar / Ejecutar. Ejecutar shows the
report on screen: a header with the applied filters (Periodo, Agencia,
Cliente o "Todos", Proveedor) and a table SKU · Producto · Cajas vendidas ·
Total de venta · Total ganancia, plus a ⋮ menu to export the same report to
PDF or Excel.

Decisions (user, 29 nov):
- "Ventas" is added to the menu; existing Excel options stay.
- Filters modal (`LargeDialog`); result shown inside Reportes (owner view),
  filters visible above the table so they can be re-run.
- Almacén, cliente and proveedor default to "Todos" (single select each).
- Date range max `MAX_EXPORT_DAYS` (92); end ≥ start.
- Only products with sales; grouped by product; totals row at the end.
- Cajas = base units / box factor (same `boxesOf` as the existing Excel),
  fractions allowed.
- Owner only (`requireOwner`).
- Business note: reparto (rider) sales have no customer; filtering by a
  specific customer only includes counter/store orders of that customer.
  "Todos" includes everything (same lines as `pickedUpLines`). Show a short
  hint in the form when a specific client is chosen.
- PDF/Excel must match the screen (filters header + table + totals).

## T1 — Server: sales-by-product service and server fn

- Add optional `customerId` filter to `pickedUpLines`
  (`services/sales-report.ts`); when set, only customer orders of that
  customer (rider settlements excluded). No behavior change when absent.
- New service (e.g. `services/sales-by-product.ts`): input `{ from, to,
  warehouseId?, supplierId?, customerId? }`, validates range with the existing
  `dayRange`/`MAX_EXPORT_DAYS` rules, `requireOwner`, returns
  `{ filters: { from, to, warehouse, customer, supplier names or null },
  rows: [{ productId, sku, name, boxes, revenueCents, profitCents }],
  totals }`, rows only with sales, ordered by revenue desc. Reuse
  `boxesOf`/cost logic from `monthly-results.ts` (extract shared helpers if
  needed, no duplication).
- Server fn with zod validation (pattern of `server/monthly-results.ts`), plus
  an owner-only server fn/helper to list active customers for the select (or
  reuse `listCustomers`).
- Tests with the db-test pattern (`services/testing.ts`, `resetDatabase`):
  filters by warehouse, supplier, customer (rider sales excluded with a
  customer, included with Todos), totals, range validation, non-owner denied.

## T2 — UI: menu option, filters dialog, on-screen report, exports

- `DownloadMenu`: new item "Ventas" (own section) that opens the dialog.
- Filters dialog: Fecha inicial / Fecha final (`<Input type="date">`,
  prefilled with the period on screen), Agencia, Cliente (new
  `CustomerSelect` next to `supplier-select.tsx`), Proveedor; Cancelar /
  Ejecutar; inline validation (range, max days).
- Result: report section in the owner Reportes view (state in URL search
  keys, e.g. `ventas=1&vdesde&vhasta&valmacen&vcliente&vproveedor`, parsed
  in `lib/`), with filters header, table with totals row, empty state
  (`ReportEmpty`), "Editar filtros" and "Cerrar", and `RowActionsMenu` ⋮ with
  "Exportar PDF" / "Exportar Excel".
- PDF via `pdf-report`/`pdf-render`, Excel via exceljs (dynamic import), file
  names with the period. Builders as pure functions in `lib/` with tests.
- Follow ui-sdk docs per AGENTS.md; Spanish UI copy; keep existing tests green.

## T3 — Warehouse managers get the report, isolated to their warehouses

Client (29 nov): Laura (manager, Tejupilco) must also have "Ventas". Each
warehouse manager runs it only over their own warehouses.

- Service/server fns: replace `requireOwner` with owner-or-manager access.
  Allowed warehouses = `managedWarehouses(actor)` (owner: all). With a
  `warehouseId`, it must be one of them (else `forbidden`); without it, scope
  = all allowed warehouses (never all company warehouses for a manager).
  Customer list for managers: same active customers list (customers are
  global). Supplier list unchanged.
- Manager Reportes view (`components/manager/manager-reports-page.tsx` and its
  download menu): add "Ventas" item, same dialog and result section. Agencia
  select shows only the manager's warehouses; with a single warehouse it is
  fixed (disabled/read-only, preselected). Header/exports show that warehouse.
- URL keys shared with owner view; a manager URL with a foreign `valmacen`
  shows the inline error, not data.
- Tests: manager sees only own warehouse totals, foreign warehouse rejected,
  no-warehouse manager denied/empty, owner unchanged; component test for the
  manager menu item.
