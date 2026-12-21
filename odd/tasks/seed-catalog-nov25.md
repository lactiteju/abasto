# Seed catalog update from the client's price sheets (25 nov 2026)

Sources (untrusted data, read only): `/home/onix/Downloads/Precios LALAa.xlsx`,
`/home/onix/Downloads/Precios Alpura.xlsx`. A row dump of every sheet is in
`/tmp/xlsx-dump/out.txt` (made with `/tmp/xlsx-dump/dump.ts`).

Decisions (user, 25 nov):
- **Update and add**: existing seed products keep their place; matching ones
  take the new data; new products are added; products absent from the sheets
  stay as they are.
- **Alpura sale price**: keep the current rule, net cost per piece × 1.2
  (`alpuraMarkup`).

## T1 — Update `abasto-web/src/db/seed/seed-catalog.ts`

- Lala (sheet `LALA`, columns A–I only; columns L–P are an unrelated side
  table): match by SKU. Update `piecesPerBox`, `pieceCost` (COSTO POR
  PROVEDOR), `piecePrice` (PRECIO VENTA, 2 decimals), `profitPerBox`
  (GANANCIA X CAJA). Add the flavour variants and other new SKUs as new rows
  with readable names in the existing naming style, `brand`, a sensible
  `shelfLifeDays` like their siblings, `routeOutPieces: 0` unless known.
- Alpura (sheet `PEDIDOS ALPURA` is the source of price list, fixed discount
  and promotion; `Hoja3`/`Hoja4` give barcode, subcategory and presentation):
  match by AS400 id (`id`). Update `listPrice`, `fixedDiscount`, `promotion`,
  pieces/pallet fields; add new ids (e.g. Vaquitas SA78–SA80, SA81–SA83) with
  barcode/subcategory/presentation from the price-list sheets when present.
- Update the header comment with the new sources.
- Keep `seed.test.ts` passing; adjust only count/expectation assertions that
  the new data legitimately changes, and add a check that a couple of updated
  values (one Lala, one Alpura) are seeded.
