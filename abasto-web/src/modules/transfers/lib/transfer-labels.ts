import { formatQuantity } from '#/modules/inventory/lib/quantity'

/** What a transfer status is called on screen (the stored values are kept). */
export function transferStatusLabel(status: string): string {
  if (status === 'En tránsito') return 'En camino'
  if (status === 'Recibido con diferencia') return 'Recibido parcial'
  return status
}

type UnitLine = {
  unit: string
  quantity: number
  receivedQuantity: number | null
}

/** `1 pieza`, `8 piezas`: a count with its unit in the right number. `null` = mixed units. */
export function unitCount(count: number, unit: string | null): string {
  return formatQuantity(count, {
    packName: '',
    factor: 1,
    unit: unit ?? 'unidad',
  })
}

/** The unit every line shares; `null` when the transfer mixes units. */
function sharedUnit(lines: ReadonlyArray<{ unit: string }>): string | null {
  const first = lines.at(0)?.unit
  return first !== undefined && lines.every(({ unit }) => unit === first)
    ? first
    : null
}

/** `8 piezas`, or `5 de 8 piezas` when less arrived than was sent. */
export function lineQuantityLabel(line: UnitLine): string {
  if (
    line.receivedQuantity !== null &&
    line.receivedQuantity !== line.quantity
  ) {
    return `${line.receivedQuantity} de ${unitCount(line.quantity, line.unit)}`
  }
  return unitCount(line.quantity, line.unit)
}

export function cancelDescription(transfer: {
  toWarehouseName: string
  sentTotal: number
  lines: ReadonlyArray<{ unit: string }>
}): string {
  const total = unitCount(transfer.sentTotal, sharedUnit(transfer.lines))
  return `Lo que va hacia ${transfer.toWarehouseName} (${total}) regresa a sus lotes de origen.`
}

export function receiveShortageWarning(
  shortage: number,
  lines: ReadonlyArray<{ unit: string }>,
): string {
  const verb = shortage === 1 ? 'Falta' : 'Faltan'
  return `${verb} ${unitCount(shortage, sharedUnit(lines))}. Esa diferencia regresa al almacén de origen y queda registrada en el traslado.`
}

export function shortageLabel(transfer: {
  shortage: number
  sentTotal: number
  lines: ReadonlyArray<{ unit: string }>
}): string {
  const unit = sharedUnit(transfer.lines)
  const verb = transfer.shortage === 1 ? 'Faltó' : 'Faltaron'
  // The count reads "3 de 8 piezas": the unit follows the sent total.
  return `${verb} ${transfer.shortage} de ${unitCount(transfer.sentTotal, unit)}`
}

/** Direction plus who sent the transfer and from where, on both sides of it. */
export function rowSubtitle(transfer: {
  direction: 'out' | 'in'
  createdByName: string
  fromWarehouseName: string
}): string {
  const direction = transfer.direction === 'out' ? 'Salida' : 'Entrada'
  return `${direction} · Enviado por ${transfer.createdByName} desde ${transfer.fromWarehouseName}`
}

type PackedLine = { unit: string; packName: string; factor: number }

/** `3 cajas + 5 piezas` using the line's own default box presentation. */
export function lineBoxes(quantity: number, line: PackedLine): string {
  return formatQuantity(quantity, {
    packName: line.packName,
    factor: line.factor,
    unit: line.unit,
  })
}

/** Total of several lines as boxes + loose pieces (`12 cajas + 7 piezas`). */
export function totalBoxes<L extends PackedLine>(
  lines: ReadonlyArray<L>,
  pick: (line: L) => number,
): string {
  let packs = 0
  let loose = 0
  for (const line of lines) {
    const quantity = pick(line)
    if (line.factor > 1) {
      packs += Math.floor(quantity / line.factor)
      loose += quantity % line.factor
    } else loose += quantity
  }
  const boxed = lines.find((line) => line.factor > 1)
  const unit = sharedUnit(lines)
  const parts: Array<string> = []
  if (boxed && packs > 0) {
    const names = new Set(
      lines.filter((l) => l.factor > 1).map((l) => l.packName),
    )
    const name = names.size === 1 ? boxed.packName : 'cajas'
    parts.push(formatQuantity(packs, { packName: '', factor: 1, unit: name }))
  }
  if (loose > 0 || !parts.length) parts.push(unitCount(loose, unit))
  return parts.join(' + ')
}

/** `3 productos · 24 piezas`: distinct products and the total sent. */
export function loadSummary(transfer: {
  sentTotal: number
  lines: ReadonlyArray<PackedLine & { productId: string; quantity: number }>
}): string {
  const products = new Set(transfer.lines.map((line) => line.productId)).size
  const noun = products === 1 ? 'producto' : 'productos'
  const total = totalBoxes(transfer.lines, (line) => line.quantity)
  return `${products} ${noun} · ${total}`
}

/** Lines ordered by product name, then lot, without touching the input. */
export function sortedLines<T extends { productName: string; lotCode: string }>(
  lines: ReadonlyArray<T>,
): Array<T> {
  return [...lines].sort(
    (a, b) =>
      a.productName.localeCompare(b.productName, 'es') ||
      a.lotCode.localeCompare(b.lotCode, 'es'),
  )
}
