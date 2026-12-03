import { parseBoxCount } from '#/modules/inventory/lib/box-count'
import {
  parseWholeNumber,
  splitBaseUnits,
} from '#/modules/inventory/lib/quantity'
import { fail } from '#/modules/inventory/lib/parsed'
import type { Parsed } from '#/modules/inventory/lib/parsed'
import {
  changedPiecePrice,
  lineTotalCents,
  piecePriceIssue,
} from '#/modules/inventory/lib/reception-price'
import type { LinePrice } from '#/modules/inventory/lib/reception-price'
import type { ReceptionInput } from '#/modules/inventory/services/supplier-reception'

/** What the dialog needs of one ordered line. */
export type ReceptionLine = {
  lineId: string
  productId: string
  orderedBoxes: number
  /** Loose ordered pieces on top of the boxes. */
  orderedPieces?: number
  /** Base units per box; 1 means the product is ordered by the piece. */
  boxFactor?: number
  /** Ordered supplier amounts; when present the price per piece is editable. */
  price?: LinePrice
}

/** The boxes that arrived (defaulting to the ordered ones) and the damaged ones are typed; the good boxes are derived. */
export type ReceptionLineDraft = {
  received: string
  /** Loose pieces received on top of the boxes; blank means none. */
  receivedPieces?: string
  damaged: string
  /** Loose pieces damaged on top of the boxes; blank means none. */
  damagedPieces?: string
  expiresOn: string
  /** Checked when the good boxes carry no expiry date. */
  noExpiry?: boolean
  /** Typed list price per piece; undefined keeps the ordered price. */
  price?: string
}

export type ReplacementDraft = {
  boxes: string
  /** Loose pieces on top of the boxes; blank means none. */
  pieces?: string
  expiresOn: string
  /** Checked when the replaced boxes carry no expiry date. */
  noExpiry?: boolean
}

/** Shown only after a confirmation attempt, so an untouched form is not all red. */
export const missingExpiry = 'Indica la caducidad o marca «Sin caducidad».'

/** Stock that enters must carry a date or an explicit "no expiry". */
const declaresExpiry = (entry: { expiresOn: string; noExpiry?: boolean }) =>
  Boolean(entry.expiresOn) || entry.noExpiry === true

/** Server fields for the expiry: the date wins over the "no expiry" mark. */
const expiryFields = (entry: { expiresOn: string; noExpiry?: boolean }) =>
  entry.expiresOn
    ? { expiresOn: entry.expiresOn }
    : entry.noExpiry
      ? { noExpiry: true }
      : {}

/** Reception form state; every field stays as typed text. */
export type ReceptionDraft = {
  /** By line id. */
  lines: Readonly<Record<string, ReceptionLineDraft | undefined>>
  /** By pending id; only for open "Por reponer" balances of the supplier. */
  replacements: Readonly<Record<string, ReplacementDraft | undefined>>
}

/**
 * What the supplier owes on one balance: whole boxes, or open pieces with the
 * balance's pieces per box (to allow loose pieces).
 */
export type OwedAmount = number | { units: number; boxFactor: number }

/** Open "Por reponer" amounts by pending id for the order's supplier. */
export type OwedBoxes = Readonly<Record<string, OwedAmount | undefined>>

const owedUnits = (owed: OwedAmount | undefined) =>
  typeof owed === 'object' ? owed.units : (owed ?? 0)

const owedFactor = (owed: OwedAmount | undefined) =>
  typeof owed === 'object' ? Math.max(owed.boxFactor, 1) : 1

/** A line as it starts: everything ordered arrived, nothing damaged. */
export const emptyLine = (line: {
  orderedBoxes: number
  orderedPieces?: number
}): ReceptionLineDraft => ({
  received: String(line.orderedBoxes),
  ...(line.orderedPieces ? { receivedPieces: String(line.orderedPieces) } : {}),
  damaged: '0',
  expiresOn: '',
  noExpiry: false,
})

/** Starts from "everything ordered arrived good"; the user types what differs. */
export function initialReception(
  lines: ReadonlyArray<ReceptionLine>,
): ReceptionDraft {
  return {
    lines: Object.fromEntries(
      lines.map((line) => [line.lineId, emptyLine(line)]),
    ),
    replacements: {},
  }
}

const count = (text: string) => {
  const parsed = parseBoxCount(text)
  return parsed.ok ? parsed.value : 0
}

/** Received − damaged, never below zero. */
export const goodBoxes = (received: string, damaged: string) =>
  Math.max(count(received) - count(damaged), 0)

const pieceCount = (text: string | undefined) => {
  const parsed = parseWholeNumber(text ?? '')
  return parsed.ok ? parsed.value : 0
}

const factorOf = (line: { boxFactor?: number }) =>
  Math.max(line.boxFactor ?? 1, 1)

/** Pieces of the received (or damaged) amount typed: boxes × factor + loose pieces. */
export const typedUnits = (
  line: { boxFactor?: number },
  boxes: string,
  pieces: string | undefined,
) => count(boxes) * factorOf(line) + pieceCount(pieces)

/** Pieces ordered on a line: boxes × factor + loose pieces. */
export const orderedUnits = (line: ReceptionLine) =>
  line.orderedBoxes * factorOf(line) + (line.orderedPieces ?? 0)

const receivedUnitsOf = (line: ReceptionLine, entry: ReceptionLineDraft) =>
  typedUnits(line, entry.received, entry.receivedPieces)

const damagedUnitsOf = (line: ReceptionLine, entry: ReceptionLineDraft) =>
  typedUnits(line, entry.damaged, entry.damagedPieces)

/** Good pieces of a line: received − damaged, never below zero. */
export const goodUnits = (line: ReceptionLine, entry: ReceptionLineDraft) =>
  Math.max(receivedUnitsOf(line, entry) - damagedUnitsOf(line, entry), 0)

/** Problems by line id (and by pending id for replacements); empty when valid. */
export function receptionIssues(
  lines: ReadonlyArray<ReceptionLine>,
  draft: ReceptionDraft,
  owed: OwedBoxes,
): Record<string, string> {
  const issues: Record<string, string> = {}
  for (const line of lines) {
    const entry = draft.lines[line.lineId] ?? emptyLine(line)
    const received = parseBoxCount(entry.received)
    const damaged = parseBoxCount(entry.damaged)
    const receivedPieces = parseWholeNumber(entry.receivedPieces ?? '')
    const damagedPieces = parseWholeNumber(entry.damagedPieces ?? '')
    const priceIssue = piecePriceIssue(line, entry.price)
    if (!received.ok) issues[line.lineId] = received.message
    else if (!damaged.ok) issues[line.lineId] = damaged.message
    else if (!receivedPieces.ok) issues[line.lineId] = receivedPieces.message
    else if (!damagedPieces.ok) issues[line.lineId] = damagedPieces.message
    else if (damagedUnitsOf(line, entry) > receivedUnitsOf(line, entry)) {
      issues[line.lineId] =
        `Las dañadas no pueden superar las ${line.boxFactor === 1 ? 'piezas' : 'cajas'} recibidas.`
    } else if (priceIssue) {
      issues[line.lineId] = priceIssue
    } else if (goodUnits(line, entry) > 0 && !declaresExpiry(entry)) {
      issues[line.lineId] = missingExpiry
    }
  }
  for (const [pendingId, item] of Object.entries(draft.replacements)) {
    if (!item) continue
    const boxes = parseBoxCount(item.boxes)
    const pieces = parseWholeNumber(item.pieces ?? '')
    const factor = owedFactor(owed[pendingId])
    const limit = owedUnits(owed[pendingId])
    if (!boxes.ok) issues[pendingId] = boxes.message
    else if (!pieces.ok) issues[pendingId] = pieces.message
    else if (boxes.value * factor + pieces.value > limit) {
      const split = splitBaseUnits(limit, factor)
      issues[pendingId] =
        `El proveedor debe ${amountText(split.packs, split.loose, 'caja', 'cajas')}.`
    } else if (boxes.value + pieces.value > 0 && !declaresExpiry(item)) {
      issues[pendingId] = missingExpiry
    }
  }
  return issues
}

/** Boxes that did not arrive: ordered − received, never below zero. */
export const missingBoxes = (ordered: number, received: string) =>
  Math.max(ordered - count(received), 0)

/** Boxes received above the ordered ones: they enter stock at no cost. */
export const surplusBoxes = (ordered: number, received: string) =>
  Math.max(count(received) - ordered, 0)

/** What the confirmation will record: totals across lines, as boxes plus loose pieces. */
export function receptionSummary(
  lines: ReadonlyArray<ReceptionLine>,
  draft: ReceptionDraft,
) {
  const sum = { good: 0, damaged: 0, missing: 0, surplus: 0 }
  const loose = {
    goodPieces: 0,
    damagedPieces: 0,
    missingPieces: 0,
    surplusPieces: 0,
  }
  const add = (
    key: keyof typeof sum,
    pieceKey: keyof typeof loose,
    units: number,
    factor: number,
  ) => {
    const split = splitBaseUnits(units, factor)
    sum[key] += split.packs
    loose[pieceKey] += split.loose
  }
  for (const line of lines) {
    const entry = draft.lines[line.lineId] ?? emptyLine(line)
    const factor = factorOf(line)
    const received = receivedUnitsOf(line, entry)
    const ordered = orderedUnits(line)
    add('good', 'goodPieces', goodUnits(line, entry), factor)
    add('damaged', 'damagedPieces', damagedUnitsOf(line, entry), factor)
    add('missing', 'missingPieces', Math.max(ordered - received, 0), factor)
    add('surplus', 'surplusPieces', Math.max(received - ordered, 0), factor)
  }
  return { ...sum, ...loose }
}

/** Shown when stock that enters is already past its expiry and not yet confirmed. */
export const expiredNotConfirmed =
  'Hay productos que entran con la caducidad vencida. Confirma que quieres recibirlos.'

/**
 * Line ids and pending ids whose entering boxes carry an expiry date before
 * `today` (YYYY-MM-DD): they would become expired stock.
 */
export function expiredEntries(
  lines: ReadonlyArray<ReceptionLine>,
  draft: ReceptionDraft,
  today: string,
): Array<string> {
  const expired: Array<string> = []
  for (const line of lines) {
    const entry = draft.lines[line.lineId]
    if (!entry?.expiresOn || entry.expiresOn >= today) continue
    if (goodUnits(line, entry) > 0) {
      expired.push(line.lineId)
    }
  }
  for (const [pendingId, item] of Object.entries(draft.replacements)) {
    if (!item?.expiresOn || item.expiresOn >= today) continue
    if (count(item.boxes) + pieceCount(item.pieces) > 0) {
      expired.push(pendingId)
    }
  }
  return expired
}

type ConfirmOptions = {
  /** Today in the business time zone; enables the expired-stock check. */
  today?: string
  /** The user explicitly accepted receiving expired stock. */
  confirmExpired?: boolean
  /** Also save changed prices per piece on the catalog; sent only when one changed. */
  updateCatalogPrices?: boolean
}

/** Reception form → server input; replacements only where boxes were typed. */
export function receptionInputFromDraft(
  purchaseId: string,
  lines: ReadonlyArray<ReceptionLine>,
  draft: ReceptionDraft,
  owed: OwedBoxes,
  {
    today,
    confirmExpired = false,
    updateCatalogPrices = false,
  }: ConfirmOptions = {},
): Parsed<ReceptionInput> {
  const issue = Object.values(receptionIssues(lines, draft, owed)).at(0)
  if (issue) return fail(issue)
  const hasExpired = today
    ? expiredEntries(lines, draft, today).length > 0
    : false
  if (hasExpired && !confirmExpired) return fail(expiredNotConfirmed)
  const entries = lines.map((line) => {
    const entry = draft.lines[line.lineId] ?? emptyLine(line)
    const price = changedPiecePrice(line, entry.price)
    const receivedPieces = pieceCount(entry.receivedPieces)
    const damagedPieces = pieceCount(entry.damagedPieces)
    return {
      lineId: line.lineId,
      receivedBoxes: count(entry.received),
      ...(receivedPieces > 0 ? { receivedPieces } : {}),
      damagedBoxes: count(entry.damaged),
      ...(damagedPieces > 0 ? { damagedPieces } : {}),
      ...expiryFields(entry),
      ...(price === undefined ? {} : { listPricePerPiece: price }),
    }
  })
  const repriced = entries.some((entry) => 'listPricePerPiece' in entry)
  const replacements = Object.entries(draft.replacements).flatMap(
    ([pendingId, item]) => {
      const boxes = item ? count(item.boxes) : 0
      const pieces = item ? pieceCount(item.pieces) : 0
      if (!item || boxes + pieces === 0) return []
      return [
        {
          pendingId,
          boxes,
          ...(pieces > 0 ? { pieces } : {}),
          ...expiryFields(item),
        },
      ]
    },
  )
  return {
    ok: true,
    value: {
      purchaseId,
      lines: entries,
      ...(repriced && updateCatalogPrices ? { updateCatalogPrices: true } : {}),
      ...(replacements.length ? { replacements } : {}),
      ...(hasExpired ? { confirmExpired: true } : {}),
    },
  }
}

/**
 * Order total at the typed prices (net, before discounted balances; invalid
 * prices count at the ordered one) and how many lines changed their price.
 */
export function receptionTotals(
  lines: ReadonlyArray<ReceptionLine>,
  draft: ReceptionDraft,
) {
  return lines.reduce(
    (total, line) => {
      const typed = draft.lines[line.lineId]?.price
      const cents =
        lineTotalCents(line, typed) ?? lineTotalCents(line, undefined) ?? 0
      return {
        totalCents: total.totalCents + cents,
        changed:
          total.changed +
          (changedPiecePrice(line, typed) === undefined ? 0 : 1),
      }
    },
    { totalCents: 0, changed: 0 },
  )
}

/** Boxes typed across all replacements; invalid text counts as zero. */
export const replacementBoxes = (draft: ReceptionDraft) =>
  Object.values(draft.replacements).reduce(
    (total, item) => total + (item ? count(item.boxes) : 0),
    0,
  )

/** Loose pieces typed across all replacements; invalid text counts as zero. */
export const replacementPieces = (draft: ReceptionDraft) =>
  Object.values(draft.replacements).reduce(
    (total, item) => total + (item ? pieceCount(item.pieces) : 0),
    0,
  )

/** Whether the replacement typed is exactly everything owed (`owedPieces` loose on top of the boxes). */
export const receivedAllOwed = (
  entry: ReplacementDraft | undefined,
  owedBoxes: number,
  owedPieces = 0,
) =>
  entry !== undefined &&
  entry.boxes.trim() === String(owedBoxes) &&
  pieceCount(entry.pieces) === owedPieces

/**
 * "Recibido" on an owed balance: everything owed arrived. Marking it again
 * undoes it. Any expiry date or "no expiry" mark already set stays.
 */
export function toggleReceived(
  replacements: ReceptionDraft['replacements'],
  pendingId: string,
  owedBoxes: number,
  owedPieces = 0,
): ReceptionDraft['replacements'] {
  const current = replacements[pendingId]
  const undo = receivedAllOwed(current, owedBoxes, owedPieces)
  return {
    ...replacements,
    [pendingId]: {
      ...current,
      expiresOn: current?.expiresOn ?? '',
      boxes: undo ? '' : String(owedBoxes),
      // Pieces appear in the draft only when there are some to fill or clear.
      ...(owedPieces > 0 || current?.pieces
        ? { pieces: undo ? '' : String(owedPieces || '') }
        : {}),
    },
  }
}

const plural = (amount: number, one: string, many: string) =>
  `${amount} ${amount === 1 ? one : many}`

/** "5 cajas + 3 pz": boxes and loose pieces, either may be zero but not both unless nothing. */
const amountText = (
  boxes: number,
  pieces: number,
  one: string,
  many: string,
) => {
  const parts = []
  if (boxes > 0 || pieces === 0) parts.push(plural(boxes, one, many))
  if (pieces > 0) parts.push(`${pieces} pz`)
  return parts.join(' + ')
}

/** One line for the confirmation: what enters stock and what stays with the supplier. */
export function receptionSummaryText(totals: {
  good: number
  replaced: number
  /** Loose pieces replaced on top of `replaced` boxes. */
  replacedPieces?: number
  missing: number
  damaged: number
  /** Boxes received above the ordered ones: they enter without cost. */
  surplus?: number
  /** Loose pieces on top of each amount's boxes. */
  goodPieces?: number
  missingPieces?: number
  damagedPieces?: number
  surplusPieces?: number
  /** Every ordered product is sold by the piece: count pieces, not boxes. */
  piecesOnly?: boolean
}) {
  const [one, many] = totals.piecesOnly
    ? ['pieza', 'piezas']
    : ['caja', 'cajas']
  const goodPieces = totals.goodPieces ?? 0
  const missingPieces = totals.missingPieces ?? 0
  const damagedPieces = totals.damagedPieces ?? 0
  const surplusPieces = totals.surplusPieces ?? 0
  const replacedPieces = totals.replacedPieces ?? 0
  const replaced =
    totals.replaced > 0 && replacedPieces > 0
      ? `${totals.replaced} + ${replacedPieces} pz`
      : replacedPieces > 0
        ? `${replacedPieces} pz`
        : String(totals.replaced)
  const entering =
    totals.good === 0 &&
    goodPieces === 0 &&
    totals.replaced === 0 &&
    replacedPieces === 0
      ? `No entra ninguna ${one}`
      : `${totals.good === 1 && goodPieces === 0 ? 'Entra' : 'Entran'} ${amountText(totals.good, goodPieces, one, many)}`
  return [
    totals.replaced > 0 || replacedPieces > 0
      ? `${entering} + ${replaced} de reposición`
      : entering,
    totals.missing > 0 || missingPieces > 0
      ? totals.missing > 0
        ? `${plural(totals.missing, 'faltante nuevo', 'faltantes nuevos')}${missingPieces > 0 ? ` + ${missingPieces} pz` : ''}`
        : `${missingPieces} pz de faltante nuevo`
      : null,
    totals.surplus || surplusPieces
      ? `${amountText(totals.surplus ?? 0, surplusPieces, one, many)} de más sin costo`
      : null,
    totals.damaged > 0 || damagedPieces > 0
      ? `${amountText(totals.damaged, damagedPieces, 'dañada', 'dañadas')} por devolver`
      : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Shown instead of the summary while the typed quantities contradict the order. */
export const summaryBlocked =
  'Corrige las cantidades marcadas para ver el resumen.'

/**
 * What the confirmation line says and whether confirming is possible. Any
 * issue but a missing expiry (asked for on confirm) blocks it, and then the
 * summary never describes boxes the error says cannot exist.
 */
export function receptionOutcome(
  lines: ReadonlyArray<ReceptionLine>,
  draft: ReceptionDraft,
  owed: OwedBoxes,
): { canConfirm: boolean; summary: string } {
  const blocked = Object.values(receptionIssues(lines, draft, owed)).some(
    (issue) => issue !== missingExpiry,
  )
  if (blocked) return { canConfirm: false, summary: summaryBlocked }
  return {
    canConfirm: true,
    summary: receptionSummaryText({
      ...receptionSummary(lines, draft),
      replaced: replacementBoxes(draft),
      replacedPieces: replacementPieces(draft),
      piecesOnly:
        lines.length > 0 && lines.every((line) => line.boxFactor === 1),
    }),
  }
}
