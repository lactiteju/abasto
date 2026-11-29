# Nota de carga para repartos «En ruta»

Client (29 nov): in Repartos, an «En ruta» assignment needs a print button:
the printed copy is the rider's load receipt (what was lent to them).

Decisions (user, 29 nov):
- One button "Imprimir carga" in the row ⋮ menu of «En ruta» assignments,
  same look as the existing «Nota de remisión» (counter/pedidos note, reused
  by `printNote` on settled assignments).
- Content is the load: product, cajas/piezas loaded, unit price and importe
  at the frozen sale prices, total; header with business, warehouse, rider,
  folio `assignmentCode(id)`, date/time; title "Nota de carga". Signature
  lines "Entregó" / "Recibió" if the remission note PDF supports them cheaply.
- Data limit: recharges and edits change `assigned_quantity` in place, there
  is no stored initial snapshot. The note prints the current load (equals the
  initial load until a recharge/edit). No schema change.
- No automatic printing.

## T1 — Load note

- `riders/lib/next-assignment.ts`: new `RowAction` `printLoad`, label
  "Imprimir carga", available for «En ruta»; icon in
  `assignment-actions-menu.tsx`; handled in `repartos-page.tsx` like
  `printNote`.
- `riders/lib/load-note.ts` (pure, tested): builds a `RemissionNote` from an
  `AssignmentDetail` using assigned quantities (boxes + loose pieces at box
  and piece prices, like `settlement-note.ts`; reuse its helpers, extract
  shared ones instead of duplicating). Download through
  `counter/lib/remission-note-pdf` with a filename like the settlement note.
- Tests for the builder and the menu actions; keep existing tests green.
