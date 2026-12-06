import type {
  AssignableProduct,
  AssignDraftLine,
} from '#/modules/riders/lib/assign-draft'
import { splitBoxes } from '#/modules/riders/lib/box-quantities'
import type { AssignmentStatus } from '#/modules/riders/db/schema'

export type RowAction =
  | 'view'
  | 'recharge'
  | 'edit'
  | 'settle'
  | 'cancel'
  | 'printNote'
  | 'printLoad'
  | 'prepareNext'
  | 'editSettlement'

/** Actions the «⋯» menu of an assignment row offers; «Ver productos» always, «Editar carga» and «Editar venta» only to the owner. */
export function rowActionsFor(
  status: AssignmentStatus,
  isOwner = false,
): Array<RowAction> {
  if (status === 'En ruta') {
    // Editing a load already on the road is for the owner only.
    return [
      'view',
      'printLoad',
      'recharge',
      ...(isOwner ? (['edit'] as const) : []),
      'settle',
      'cancel',
    ]
  }
  if (status === 'Liquidada') {
    // Correcting a settlement is for the owner only.
    return [
      'view',
      'printNote',
      'prepareNext',
      ...(isOwner ? (['editSettlement'] as const) : []),
    ]
  }
  return ['view']
}

export const rowActionLabels: Record<RowAction, string> = {
  view: 'Ver productos',
  recharge: 'Recargar',
  edit: 'Editar carga',
  settle: 'Liquidar',
  cancel: 'Cancelar',
  printNote: 'Imprimir nota',
  printLoad: 'Imprimir carga',
  prepareNext: 'Preparar siguiente reparto',
  editSettlement: 'Editar venta',
}

export type SettledLine = {
  productId: string
  productName: string
  /** Base units that came back; null until settled. */
  leftoverQuantity: number | null
}

export type NextAssignmentPrefill = {
  lines: Array<AssignDraftLine>
  /** Products that came back but have less stock now (shown capped). */
  capped: Array<string>
  /** Products that came back but have no stock available now (left out). */
  unavailable: Array<string>
}

/**
 * The next assignment's starting lines: what came back from a settled one,
 * per product as boxes + units, never more than is available now.
 */
export function prefillFromSettlement(
  settledLines: ReadonlyArray<SettledLine>,
  products: ReadonlyArray<AssignableProduct>,
): NextAssignmentPrefill {
  const lines: Array<AssignDraftLine> = []
  const capped: Array<string> = []
  const unavailable: Array<string> = []
  for (const line of settledLines) {
    const back = line.leftoverQuantity ?? 0
    if (back < 1) continue
    const product = products.find((p) => p.productId === line.productId)
    if (!product || product.available < 1) {
      unavailable.push(line.productName)
      continue
    }
    const quantity = Math.min(back, product.available)
    if (quantity < back) capped.push(product.name)
    const { boxes, units } = splitBoxes(quantity, product.boxFactor)
    lines.push({
      productId: product.productId,
      boxes: boxes > 0 ? String(boxes) : '',
      units: units > 0 ? String(units) : '',
    })
  }
  return { lines, capped, unavailable }
}

/** Heads-up for what a prefill capped or left out. */
export function prefillNotices(prefill: NextAssignmentPrefill): Array<string> {
  return [
    ...(prefill.capped.length
      ? [`Se ajustó a lo disponible: ${prefill.capped.join(', ')}.`]
      : []),
    ...(prefill.unavailable.length
      ? [
          `Sin existencia ahora, no se incluyó: ${prefill.unavailable.join(', ')}.`,
        ]
      : []),
  ]
}

/**
 * Per rider, the assignment whose leftover starts their next one: their newest
 * assignment, ignoring cancelled ones, when it is settled. `newestFirst` must
 * be sorted newest first.
 */
export function lastSettledByRider(
  newestFirst: ReadonlyArray<{
    id: string
    riderId: string
    status: AssignmentStatus
  }>,
): Map<string, string> {
  const decided = new Set<string>()
  const settled = new Map<string, string>()
  for (const { id, riderId, status } of newestFirst) {
    if (decided.has(riderId) || status === 'Cancelada') continue
    decided.add(riderId)
    if (status === 'Liquidada') settled.set(riderId, id)
  }
  return settled
}

/** Why the next assignment cannot be prepared for the rider, or null. */
export function prepareNextBlock(
  riderId: string,
  onRouteRiderIds: ReadonlySet<string>,
  riderActive: boolean,
): string | null {
  if (onRouteRiderIds.has(riderId)) {
    return 'Este repartidor ya tiene un reparto en ruta. Usa «Recargar» para agregarle producto.'
  }
  if (!riderActive) return 'Este repartidor está inactivo.'
  return null
}
