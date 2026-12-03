import { AppError } from '#/lib/errors'
import { grossLineCents, netLineCents } from '#/lib/utils/supplier-cost'
import {
  fitsInt4,
  isWholeNumber,
} from '#/modules/inventory/services/stock-ledger'

/** A line as ordered: whole boxes plus loose pieces; either may be zero, never both. */
export type OrderedAmount = { boxes: number; pieces?: number }

/** Refuses boxes or pieces that are not whole non-negative numbers, or a line with neither. */
export function validateOrderedAmount(line: OrderedAmount) {
  const pieces = line.pieces ?? 0
  if (!isWholeNumber(pieces) || pieces < 0) {
    throw new AppError(
      'invalid',
      'Las piezas deben ser un número entero mayor o igual que cero.',
    )
  }
  if (
    !isWholeNumber(line.boxes) ||
    line.boxes < 0 ||
    line.boxes + pieces <= 0
  ) {
    throw new AppError(
      'invalid',
      'Las cajas deben ser un número entero mayor que cero.',
    )
  }
}

/** Ordered pieces of a line: boxes × pieces per box + loose pieces. */
export const orderedQuantity = (line: OrderedAmount, boxFactor: number) =>
  line.boxes * boxFactor + (line.pieces ?? 0)

export const orderTooBig = () =>
  new AppError('invalid', 'El pedido es demasiado grande.')

/** Supplier terms of a line: list price, discount and promotion per piece (ten-thousandths). */
export type LineTerms = {
  listPricePerPiece: number
  fixedDiscountPerPiece: number
  promotionPerPiece: number
}

/**
 * Quantity and costs of an order line: gross = pieces × list price, net =
 * gross − pieces × (discount + promotion), each rounded half up to cents once.
 * Shared by creating and editing an order so both follow one cost rule.
 */
export function priceOrderLine(quantity: number, terms: LineTerms) {
  if (!fitsInt4(quantity)) throw orderTooBig()
  const grossCostCents = grossLineCents(quantity, terms.listPricePerPiece)
  if (!fitsInt4(grossCostCents)) throw orderTooBig()
  const totalCostCents = netLineCents(
    grossCostCents,
    quantity,
    terms.fixedDiscountPerPiece,
    terms.promotionPerPiece,
  )
  if (totalCostCents < 0) {
    throw new AppError(
      'invalid',
      'El descuento y la promoción no pueden superar el costo por pieza.',
    )
  }
  return { quantity, grossCostCents, totalCostCents }
}
