import {
  formatNoteDateTime,
  noteFilename,
} from '#/modules/counter/lib/remission-note'
import type { RemissionNoteMeta } from '#/modules/counter/lib/remission-note'
import { formatCents } from '#/modules/pricing/lib/money'
import { formatKm, formatMinutes } from '#/modules/routes/lib/route-format'
import { priceSold } from '#/modules/riders/lib/allocation-pricing'
import { assignmentCode } from '#/modules/riders/lib/settlement-note'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'

/** One product of the load: boxes and loose pieces side by side. */
export type LoadNoteRow = {
  product: string
  boxes: number
  pieces: number
  /** Box price, or «—» when the product carries no boxes. */
  boxPrice: string
  /** Piece price, or «—» when the product carries no loose pieces. */
  piecePrice: string
  amount: string
}

/** The «Nota de carga»: one row per product. No layout, only text. */
export type LoadNote = {
  business: string
  title: string
  folio: string
  date: string
  rider: string
  warehouse: string
  /** «Name · 42.3 km · 95 min» (totals only when computed); null without route. */
  route: string | null
  head: Array<string>
  /** Blank boxes at the end of each row, for the rider's return by hand. */
  returnHead: Array<string>
  rows: Array<LoadNoteRow>
  totalLabel: string
  /** Label of the blank box at the end, where the amount to settle is written. */
  settleLabel: string
  total: string
  counterSignature: string
  signature: string
  filename: string
}

type Line = AssignmentDetail['lines'][number]

const sum = (values: ReadonlyArray<number>) =>
  values.reduce((total, value) => total + value, 0)

const unit = (cents: number, units: number) => Math.round(cents / units)

type Totals = { boxes: number; pieces: number; boxCents: number; cents: number }

/** Boxes, loose pieces and their frozen-price importes of one line. */
function lineTotals(line: Line): Totals {
  const assigned = line.assignedQuantity
  if (assigned < 1) return { boxes: 0, pieces: 0, boxCents: 0, cents: 0 }
  const cents = sum(priceSold(line.allocations, assigned).map((p) => p.cents))
  const boxes = line.boxFactor > 1 ? Math.floor(assigned / line.boxFactor) : 0
  const boxCents = sum(
    priceSold(line.allocations, boxes * line.boxFactor).map((p) => p.cents),
  )
  return { boxes, pieces: assigned - boxes * line.boxFactor, boxCents, cents }
}

/** One row per product: its lines (if repeated) are added together. */
export function loadNoteRows(lines: ReadonlyArray<Line>) {
  const byProduct = new Map<string, { name: string; totals: Totals }>()
  for (const line of lines) {
    const t = lineTotals(line)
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
  return [...byProduct.values()].map(({ name, totals: t }): LoadNoteRow => {
    const pieceCents = t.cents - t.boxCents
    return {
      product: name,
      boxes: t.boxes,
      pieces: t.pieces,
      boxPrice: t.boxes > 0 ? formatCents(unit(t.boxCents, t.boxes)) : '—',
      piecePrice: t.pieces > 0 ? formatCents(unit(pieceCents, t.pieces)) : '—',
      amount: formatCents(t.cents),
    }
  })
}

/** Route name, plus km and minutes once its path has been computed. */
export function routeLabel(
  assignment: Pick<
    AssignmentDetail,
    'routeName' | 'routeDistanceKm' | 'routeDurationMin'
  >,
): string | null {
  if (!assignment.routeName) return null
  const { routeDistanceKm: km, routeDurationMin: min } = assignment
  return km !== null && min !== null
    ? `${assignment.routeName} · ${formatKm(km)} · ${formatMinutes(min)}`
    : assignment.routeName
}

/**
 * The «Nota de carga» of an assignment: what the rider holds now (the assigned
 * quantity, current after any recharge or edit) at the frozen sale prices.
 * `now` is the print time.
 */
export function buildLoadNote(
  assignment: Pick<AssignmentDetail, 'id' | 'riderName' | 'lines'> &
    Partial<
      Pick<
        AssignmentDetail,
        'routeName' | 'routeDistanceKm' | 'routeDurationMin'
      >
    >,
  meta: RemissionNoteMeta,
  now: Date,
): LoadNote {
  const code = assignmentCode(assignment.id)
  const total = sum(assignment.lines.map((line) => lineTotals(line).cents))
  return {
    business: meta.business,
    title: 'NOTA DE CARGA',
    folio: code,
    date: formatNoteDateTime(now),
    rider: assignment.riderName,
    warehouse: meta.warehouseName,
    route: routeLabel({
      routeName: assignment.routeName ?? null,
      routeDistanceKm: assignment.routeDistanceKm ?? null,
      routeDurationMin: assignment.routeDurationMin ?? null,
    }),
    head: [
      'ARTÍCULO',
      'CAJAS',
      'PIEZAS',
      'PRECIO CAJA',
      'PRECIO PIEZA',
      'IMPORTE',
    ],
    returnHead: [
      'DEVOLUCIÓN CAJAS',
      'DEVOLUCIÓN PIEZAS',
      'MERMA',
      'TOTAL A LIQUIDAR',
    ],
    rows: loadNoteRows(assignment.lines),
    totalLabel: 'TOTAL',
    settleLabel: 'TOTAL A LIQUIDAR',
    total: formatCents(total),
    counterSignature: 'Entregó',
    signature: 'Recibió',
    filename: noteFilename(`Carga ${assignment.riderName}`, now, code),
  }
}
