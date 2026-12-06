import {
  formatNoteDate,
  noteFilename,
} from '#/modules/counter/lib/remission-note'
import type { RemissionNoteMeta } from '#/modules/counter/lib/remission-note'
import { formatCents } from '#/modules/pricing/lib/money'
import { priceSold } from '#/modules/riders/lib/allocation-pricing'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'

/** "REP-3F2A9C1E": the first 8 characters of the assignment id. */
export const assignmentCode = (id: string) =>
  `REP-${id.slice(0, 8).toUpperCase()}`

const sum = (values: ReadonlyArray<number>) =>
  values.reduce((total, value) => total + value, 0)

/** Rounded unit price of a group; the importe stays the exact figure. */
const unitCents = (cents: number, units: number) => Math.round(cents / units)

type Line = AssignmentDetail['lines'][number]

/** One product of the settlement: boxes and loose pieces side by side. */
export type SettlementNoteRow = {
  product: string
  boxes: number
  pieces: number
  /** Box price, or «—» when the product sold no boxes. */
  boxPrice: string
  /** Piece price, or «—» when the product sold no loose pieces. */
  piecePrice: string
  amount: string
}

type Totals = { boxes: number; pieces: number; boxCents: number; cents: number }

/**
 * Boxes, loose pieces and importes of `sold` units of a line: whole boxes at
 * the frozen box price, pieces at the piece price, the way the settlement
 * priced them.
 */
function soldTotals(line: Line, sold: number): Totals {
  if (sold < 1) return { boxes: 0, pieces: 0, boxCents: 0, cents: 0 }
  const cents = sum(priceSold(line.allocations, sold).map((p) => p.cents))
  const boxes = line.boxFactor > 1 ? Math.floor(sold / line.boxFactor) : 0
  const boxCents = sum(
    priceSold(line.allocations, boxes * line.boxFactor).map((p) => p.cents),
  )
  return { boxes, pieces: sold - boxes * line.boxFactor, boxCents, cents }
}

/** One row per product sold: its lines (if repeated) are added together. */
export function settlementRows(lines: ReadonlyArray<Line>) {
  const byProduct = new Map<string, { name: string; totals: Totals }>()
  for (const line of lines) {
    const t = soldTotals(line, line.soldQuantity ?? 0)
    if (t.boxes + t.pieces < 1) continue
    const entry = byProduct.get(line.productId)
    if (!entry) {
      byProduct.set(line.productId, { name: line.productName, totals: t })
      continue
    }
    entry.totals = {
      boxes: entry.totals.boxes + t.boxes,
      pieces: entry.totals.pieces + t.pieces,
      boxCents: entry.totals.boxCents + t.boxCents,
      cents: entry.totals.cents + t.cents,
    }
  }
  return [...byProduct.values()].map(({ name, totals: t }) => ({
    row: {
      product: name,
      boxes: t.boxes,
      pieces: t.pieces,
      boxPrice: t.boxes > 0 ? formatCents(unitCents(t.boxCents, t.boxes)) : '—',
      piecePrice:
        t.pieces > 0
          ? formatCents(unitCents(t.cents - t.boxCents, t.pieces))
          : '—',
      amount: formatCents(t.cents),
    } satisfies SettlementNoteRow,
    cents: t.cents,
  }))
}

/** The «Nota de remisión» of a settlement: one row per product. No layout. */
export type SettlementNote = {
  business: string
  title: string
  folio: string
  date: string
  rider: string
  warehouse: string
  head: Array<string>
  rows: Array<SettlementNoteRow>
  totalLabel: string
  total: string
  /** Summary lines under the total, as [label, amount]. */
  extraTotals: Array<[string, string]>
  paidMark: string
  signature: string
  filename: string
}

/**
 * The «Nota de remisión» of a settled assignment: what the rider sold (assigned
 * − leftover) at the frozen lot prices, the expected total, and, when the cash
 * handed in differs, «Entregado» and «Faltante»/«Sobrante». No layout, only text.
 */
export function buildSettlementNote(
  assignment: Pick<
    AssignmentDetail,
    | 'id'
    | 'riderName'
    | 'createdAt'
    | 'closedAt'
    | 'expectedCents'
    | 'deliveredCents'
    | 'lines'
  >,
  meta: RemissionNoteMeta,
): SettlementNote {
  const code = assignmentCode(assignment.id)
  const priced = settlementRows(assignment.lines)
  const expected = assignment.expectedCents ?? sum(priced.map((p) => p.cents))
  const delivered = assignment.deliveredCents ?? expected
  const difference = delivered - expected
  return {
    business: meta.business,
    title: 'NOTA DE REMISIÓN',
    folio: code,
    date: formatNoteDate(assignment.closedAt ?? assignment.createdAt),
    rider: assignment.riderName,
    warehouse: meta.warehouseName,
    head: [
      'ARTÍCULO',
      'CAJAS',
      'PIEZAS',
      'PRECIO CAJA',
      'PRECIO PIEZA',
      'IMPORTE',
    ],
    rows: priced.map((p) => p.row),
    totalLabel: 'TOTAL',
    total: formatCents(expected),
    extraTotals:
      difference === 0
        ? []
        : [
            ['Entregado', formatCents(delivered)],
            difference < 0
              ? ['Faltante', formatCents(-difference)]
              : ['Sobrante', formatCents(difference)],
          ],
    paidMark: 'LIQUIDADO',
    signature: 'Recibí de conformidad',
    filename: noteFilename(
      assignment.riderName,
      assignment.closedAt ?? assignment.createdAt,
      code,
    ),
  }
}
