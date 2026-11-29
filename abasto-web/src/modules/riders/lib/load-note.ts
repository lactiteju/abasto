import {
  formatNoteDateTime,
  noteFilename,
} from '#/modules/counter/lib/remission-note'
import type {
  RemissionNote,
  RemissionNoteMeta,
} from '#/modules/counter/lib/remission-note'
import { formatCents } from '#/modules/pricing/lib/money'
import {
  assignmentCode,
  quantityRows,
} from '#/modules/riders/lib/settlement-note'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'

/**
 * The «Nota de carga» of an assignment: what the rider holds now (the assigned
 * quantity, current after any recharge or edit) at the frozen sale prices.
 * `now` is the print time. No layout, only text.
 */
export function buildLoadNote(
  assignment: Pick<AssignmentDetail, 'id' | 'riderName' | 'lines'>,
  meta: RemissionNoteMeta,
  now: Date,
): RemissionNote {
  const code = assignmentCode(assignment.id)
  const priced = assignment.lines.map((line) =>
    quantityRows(line, line.assignedQuantity),
  )
  const total = priced.reduce((sum, line) => sum + line.cents, 0)
  return {
    business: meta.business,
    title: 'NOTA DE CARGA',
    folio: code,
    date: formatNoteDateTime(now),
    customer: assignment.riderName,
    partyLabel: 'Repartidor',
    warehouse: meta.warehouseName,
    head: ['CANT.', 'ARTÍCULO', 'PRECIO', 'IMPORTE'],
    rows: priced.flatMap((line) => line.rows),
    totalLabel: 'TOTAL',
    total: formatCents(total),
    paidMark: '',
    counterSignature: 'Entregó',
    signature: 'Recibió',
    filename: noteFilename(`Carga ${assignment.riderName}`, now, code),
  }
}
