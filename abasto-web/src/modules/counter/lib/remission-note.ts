import { orderCode } from '#/modules/counter/lib/order-format'
import { formatCents } from '#/modules/pricing/lib/money'
import type { OrderDetail } from '#/modules/orders/services/order-reads'

export type RemissionNoteMeta = {
  business: string
  warehouseName: string
}

/** The note as plain strings, ready for any renderer. */
export type RemissionNote = {
  business: string
  title: string
  folio: string
  date: string
  /** Who the note is for: the customer, or the rider of a settlement. */
  customer: string
  /** Label of `customer` on the note; «Cliente» when omitted. */
  partyLabel?: string
  warehouse: string
  head: Array<string>
  rows: Array<Array<string>>
  /** Quantity summary printed left of the total, one line each (e.g. «Total de cajas: 5»). */
  counts?: Array<string>
  totalLabel: string
  total: string
  /** Summary lines under the total, as [label, amount]. */
  extraTotals?: Array<[string, string]>
  /** Stamp under the total; none is drawn when empty. */
  paidMark: string
  signature: string
  /** Optional second signature line, on the left (e.g. «Entregó»). */
  counterSignature?: string
  filename: string
}

const dateFormat = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'long',
  timeZone: 'America/Mexico_City',
})

/** «18 de noviembre de 2026», in the business time zone. */
export const formatNoteDate = (date: Date) => dateFormat.format(date)

const dateTimeFormat = new Intl.DateTimeFormat('es-MX', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'America/Mexico_City',
})

/** «18 de noviembre de 2026, 12:30 p.m.», in the business time zone. */
export const formatNoteDateTime = (date: Date) => dateTimeFormat.format(date)

const numericDate = new Intl.DateTimeFormat('es-MX', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Mexico_City',
})

/**
 * Download name of a note: «<cliente> <dd-mm-aaaa> <folio>.pdf», in the
 * business time zone, without the characters Windows refuses in file names.
 */
export function noteFilename(party: string, date: Date, code: string) {
  const name =
    party
      .replace(/\s*[\\/]\s*/g, ' - ')
      // eslint-disable-next-line no-control-regex
      .replace(/[:*?"<>|\u0000-\u001f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60)
      .replace(/[\s.-]+$/, '') || 'nota'
  const day = numericDate.format(date).replace(/\//g, '-')
  return `${name} ${day} ${code}.pdf`
}

type CountedLine = { quantity: number; factor: number }

/**
 * Quantity summary of a note: «Total de cajas: N» adds the lines sold in a
 * box presentation (factor > 1); «Piezas: M» the lines sold by the piece,
 * and only appears when there are any.
 */
export function noteCounts(lines: ReadonlyArray<CountedLine>): Array<string> {
  let boxes = 0
  let pieces = 0
  for (const line of lines) {
    if (line.factor > 1) boxes += line.quantity
    else pieces += line.quantity
  }
  return [
    `Total de cajas: ${boxes}`,
    ...(pieces > 0 ? [`Piezas: ${pieces}`] : []),
  ]
}

/** Builds the «Nota de remisión» of a picked-up order: no layout, only text. */
export function buildRemissionNote(
  order: Pick<
    OrderDetail,
    | 'id'
    | 'customerName'
    | 'totalCents'
    | 'createdAt'
    | 'closedAt'
    | 'lines'
    | 'status'
    | 'deliveryFeeCents'
  >,
  meta: RemissionNoteMeta,
): RemissionNote {
  const code = orderCode(order.id)
  const date = order.closedAt ?? order.createdAt
  return {
    business: meta.business,
    title: 'NOTA DE REMISIÓN',
    folio: code,
    date: dateFormat.format(date),
    customer: order.customerName,
    warehouse: meta.warehouseName,
    head: ['CANT.', 'SKU', 'ARTÍCULO', 'PRECIO', 'IMPORTE'],
    // A to Z by article, so the sheet reads like the shelf.
    rows: order.lines
      .map((line) => ({
        line,
        article: `${line.productName} ${line.presentationName}`,
      }))
      .sort((a, b) =>
        a.article.localeCompare(b.article, 'es', { sensitivity: 'base' }),
      )
      .map(({ line, article }) => [
        String(line.quantity),
        line.sku,
        article,
        formatCents(line.unitPriceCents),
        formatCents(line.lineTotalCents),
      ])
      // The delivery fee is part of the total: show it as its own line.
      .concat(
        order.deliveryFeeCents > 0
          ? [
              [
                '1',
                '',
                'Envío a domicilio',
                formatCents(order.deliveryFeeCents),
                formatCents(order.deliveryFeeCents),
              ],
            ]
          : [],
      ),
    counts: noteCounts(order.lines),
    totalLabel: 'TOTAL',
    total: formatCents(order.totalCents),
    // A reserved order is not paid yet: no stamp.
    paidMark: order.status === 'Reservado' ? '' : 'PAGADO',
    signature: 'Recibí de conformidad',
    filename: noteFilename(order.customerName, date, code),
  }
}
