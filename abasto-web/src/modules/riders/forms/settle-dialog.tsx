import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { Field, FieldInput } from '#/modules/inventory/components/form-controls'
import {
  FormError,
  WarningInline,
} from '#/modules/inventory/components/info-blocks'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'
import { useBusiness } from '#/modules/business/hooks/use-business'
import { cn } from '#/lib/utils/cn'
import { formatCents } from '#/modules/pricing/lib/money'
import { printSettlementNote } from '#/modules/riders/hooks/use-settlement-note'
import { useRiderActions } from '#/modules/riders/hooks/use-rider-actions'
import {
  describeQuantity,
  splitBoxes,
} from '#/modules/riders/lib/box-quantities'
import { differenceLabel } from '#/modules/riders/lib/assignment-view'
import { deliveredText } from '#/modules/riders/lib/delivered-prefill'
import { exactAmountText } from '#/modules/riders/lib/exact-amount'
import {
  clampBoxesText,
  clampScrapText,
  clampUnitsText,
} from '#/modules/riders/lib/leftover-caps'
import { leftoverPrefill } from '#/modules/riders/lib/rider-sales'
import { previewSettlement } from '#/modules/riders/lib/settlement-preview'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'

type SettleDialogProps = {
  assignment: AssignmentDetail
  /** Owner correction of an already settled delivery. */
  editing?: boolean
  /** Settling posts the sale in the open cash session. */
  cashOpen: boolean
  /** Shown on the printed nota. */
  warehouseName: string
  onClose: () => void
}

type Typed = Record<string, { boxes: string; units: string; scrap: string }>

/** The stored return and merma of a settled delivery, as the dialog's fields. */
function settledTexts(assignment: AssignmentDetail): Typed {
  const text = (value: number) => (value > 0 ? String(value) : '')
  return Object.fromEntries(
    assignment.lines.map((line) => {
      const { boxes, units } = splitBoxes(
        line.leftoverQuantity ?? 0,
        line.boxFactor,
      )
      return [
        line.id,
        {
          boxes: text(boxes),
          units: text(units),
          scrap: text(line.scrapQuantity ?? 0),
        },
      ]
    }),
  )
}

/**
 * What the rider's declared sales prefill: «Regresó» = assigned − sold (staff
 * can still correct) and the cash those sales brought.
 */
function salesPrefill(assignment: AssignmentDetail) {
  const sold = new Map<string, number>()
  for (const sale of assignment.sales) {
    for (const line of sale.lines) {
      sold.set(line.productId, (sold.get(line.productId) ?? 0) + line.baseQuantity)
    }
  }
  const text = (value: string) => (value === '0' ? '' : value)
  const typed: Typed = Object.fromEntries(
    assignment.lines.map((line) => {
      const { boxes, units } = leftoverPrefill(
        line.assignedQuantity,
        sold.get(line.productId) ?? 0,
        line.boxFactor,
      )
      return [line.id, { boxes: text(boxes), units: text(units), scrap: '' }]
    }),
  )
  const cashCents = assignment.sales.reduce((sum, s) => sum + s.totalCents, 0)
  return { typed, cashCents }
}

/** Per product: what was assigned, what came back and what was sold; then the cash. */
export function SettleDialog({
  assignment,
  editing = false,
  cashOpen,
  warehouseName,
  onClose,
}: SettleDialogProps) {
  const actions = useRiderActions()
  const prefill = !editing && assignment.sales.length > 0
  const [typed, setTyped] = useState<Typed>(() =>
    editing
      ? settledTexts(assignment)
      : prefill
        ? salesPrefill(assignment).typed
        : {},
  )
  // null until the user types: the field then follows the expected amount
  // (or, with declared sales, starts at the cash they brought).
  const [typedDelivered, setDelivered] = useState<string | null>(
    editing && assignment.deliveredCents !== null
      ? exactAmountText(assignment.deliveredCents)
      : prefill
        ? exactAmountText(salesPrefill(assignment).cashCents)
        : null,
  )
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  // Second step: the owner confirms before the settlement is saved.
  const [confirming, setConfirming] = useState(false)

  const leftoverOf = (lineId: string) =>
    typed[lineId] ?? { boxes: '', units: '', scrap: '' }
  const previewLines = assignment.lines.map((line) => ({
    assignedQuantity: line.assignedQuantity,
    boxFactor: line.boxFactor,
    allocations: line.allocations,
    ...leftoverOf(line.id),
  }))
  const delivered = deliveredText(
    typedDelivered,
    previewSettlement(previewLines, '').expectedCents,
  )
  const preview = previewSettlement(previewLines, delivered)

  const business = useBusiness()
  const noReturns = assignment.lines.every((line) => {
    const { boxes, units, scrap } = leftoverOf(line.id)
    return !Number(boxes || 0) && !Number(units || 0) && !Number(scrap || 0)
  })

  async function submit() {
    if (!preview.valid || preview.deliveredCents === null) {
      return setError(
        preview.deliveredError ??
          'Revisa lo que regresó de cada producto y el dinero entregado.',
      )
    }
    setError(null)
    if (!confirming) return setConfirming(true)
    setPending(true)
    const save = editing ? actions.editSettlement : actions.settle
    const result = await save({
      assignmentId: assignment.id,
      deliveredCents: preview.deliveredCents,
      lines: assignment.lines.map((line) => {
        const { boxes, units, scrap } = leftoverOf(line.id)
        return {
          lineId: line.id,
          boxes: Number(boxes || 0),
          units: Number(units || 0),
          scrap: Number(scrap || 0),
        }
      }),
    })
    setPending(false)
    if (result) {
      onClose()
      // The client wants the nota printed with every settlement.
      if (!editing) {
        void printSettlementNote(result.data, warehouseName, business.name)
      }
    }
  }

  return (
    <InventoryDialog
      title={`${editing ? 'Editar venta' : 'Liquidar reparto'} de ${assignment.riderName}`}
      description={
        editing
          ? 'Corrige lo que regresó, la merma y el dinero entregado. El inventario se ajusta con la diferencia y la caja abierta hoy recibe el ajuste de dinero.'
          : 'Escribe lo que regresó de cada producto y el dinero que entregó. Lo que regresó vuelve al almacén, la merma (dañado) se da de baja y el resto se vende. A la caja entra el dinero entregado; la diferencia queda en el reparto.'
      }
      onClose={onClose}
      size="count"
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        {!cashOpen && !editing && (
          <WarningInline>
            Abre la caja en Ventas para liquidar.{' '}
            <Link to="/mostrador" className="font-semibold underline">
              Ir a Ventas
            </Link>
          </WarningInline>
        )}
        {prefill && (
          <p
            data-testid="sales-prefill"
            className="rounded-[10px] bg-[#f6f1fb] px-4 py-3 text-sm text-[#5f4a51]"
          >
            Se precargó con {assignment.sales.length}{' '}
            {assignment.sales.length === 1 ? 'venta' : 'ventas'} que{' '}
            {assignment.riderName} declaró en el camino (
            {formatCents(salesPrefill(assignment).cashCents)} en efectivo).
            Revisa lo que regresó y el dinero antes de liquidar.
          </p>
        )}
        {assignment.lines.map((line, index) => {
          const row = preview.lines[index]
          const { boxes, units, scrap } = leftoverOf(line.id)
          const scrapUnits = Number(scrap || 0)
          const update = (
            change: Partial<{ boxes: string; units: string; scrap: string }>,
          ) =>
            setTyped({
              ...typed,
              [line.id]: { boxes, units, scrap, ...change },
            })
          return (
            <div
              key={line.id}
              className="grid gap-3 rounded-[10px] border border-[#efe9e3] p-4"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <strong className="text-[#5f4a51]">{line.productName}</strong>
                <small className="text-[#907e84]">
                  Asignado:{' '}
                  {describeQuantity(line.assignedQuantity, line.boxFactor)} ·
                  caja = {line.boxFactor} unidades
                </small>
              </div>
              <div className="grid items-end gap-3 md:grid-cols-[110px_110px_110px_minmax(0,1fr)]">
                <Field label="Regresó (cajas)">
                  <FieldInput
                    inputMode="numeric"
                    placeholder="0"
                    value={boxes}
                    onChange={(event) => {
                      const nextBoxes = clampBoxesText(
                        event.target.value,
                        line.assignedQuantity,
                        line.boxFactor,
                        scrapUnits,
                      )
                      update({
                        boxes: nextBoxes,
                        units: clampUnitsText(
                          units,
                          line.assignedQuantity,
                          line.boxFactor,
                          nextBoxes,
                          scrapUnits,
                        ),
                      })
                    }}
                  />
                </Field>
                <Field label="Regresó (unidades)">
                  <FieldInput
                    inputMode="numeric"
                    placeholder="0"
                    value={units}
                    onChange={(event) =>
                      update({
                        units: clampUnitsText(
                          event.target.value,
                          line.assignedQuantity,
                          line.boxFactor,
                          boxes,
                          scrapUnits,
                        ),
                      })
                    }
                  />
                </Field>
                <Field label="Merma (pzas)">
                  <FieldInput
                    inputMode="numeric"
                    placeholder="0"
                    value={scrap}
                    onChange={(event) =>
                      update({
                        scrap: clampScrapText(
                          event.target.value,
                          line.assignedQuantity,
                          Number(boxes || 0) * line.boxFactor +
                            Number(units || 0),
                        ),
                      })
                    }
                  />
                </Field>
                <p className="pb-2.5 text-sm text-[#785e67]">
                  {row.error ? (
                    <span role="alert" className="text-[#b26357]">
                      {row.error}
                    </span>
                  ) : (
                    <>
                      Vendió{' '}
                      <strong>
                        {describeQuantity(row.sold, line.boxFactor)}
                      </strong>{' '}
                      · {formatCents(row.expectedCents)}
                      {row.scrap > 0 && ` · merma ${row.scrap} pzas`}
                    </>
                  )}
                </p>
              </div>
            </div>
          )
        })}
        <div className="grid items-end gap-4 md:grid-cols-3">
          <Figure
            label="Monto esperado"
            value={formatCents(preview.expectedCents)}
          />
          <div className="flex flex-col gap-[7px]">
            <Field label="Dinero entregado (pesos)">
              <FieldInput
                inputMode="decimal"
                placeholder="0.00"
                value={delivered}
                onChange={(event) => setDelivered(event.target.value)}
              />
            </Field>
            <ActionButton
              type="button"
              className="min-h-9 self-start px-3"
              disabled={preview.lines.some((row) => row.error)}
              onClick={() =>
                setDelivered(exactAmountText(preview.expectedCents))
              }
            >
              Exacto
            </ActionButton>
          </div>
          <Figure
            label="Diferencia"
            value={
              preview.differenceCents === null
                ? '—'
                : differenceLabel(preview.differenceCents)
            }
            tone={preview.kind}
          />
        </div>
        {delivered !== '' && preview.deliveredError && (
          <p role="alert" className="text-xs text-[#b26357]">
            {preview.deliveredError}
          </p>
        )}
        {error && <FormError>{error}</FormError>}
        {confirming && (
          <WarningInline>
            {noReturns
              ? 'No escribiste regresos ni merma de ningún producto: todo se cobrará como vendido. '
              : ''}
            {editing
              ? '¿Confirmas corregir la venta con estos regresos y '
              : '¿Confirmas liquidar el reparto con estos regresos y '}
            {formatCents(preview.deliveredCents ?? 0)} entregados?
            {editing
              ? ' Se ajustarán inventario, caja y reportes.'
              : ' Ya no se podrá cambiar.'}
          </WarningInline>
        )}
        <DialogActions>
          <ActionButton
            type="button"
            onClick={confirming ? () => setConfirming(false) : onClose}
          >
            {confirming ? 'Volver a revisar' : 'Cancelar'}
          </ActionButton>
          <ActionButton
            tone="primary"
            type="submit"
            disabled={pending || (!cashOpen && !editing)}
          >
            {editing
              ? confirming
                ? 'Sí, guardar corrección'
                : 'Guardar corrección'
              : confirming
                ? 'Sí, liquidar reparto'
                : 'Liquidar reparto'}
          </ActionButton>
        </DialogActions>
      </form>
    </InventoryDialog>
  )
}

function Figure({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'exact' | 'shortage' | 'surplus' | null
}) {
  return (
    <div>
      <span className="block text-[13px] font-medium text-[#513f45]">
        {label}
      </span>
      <strong
        className={cn(
          'text-lg font-[650] text-[#3b2251] tabular-nums',
          tone === 'shortage' && 'text-[#b26357]',
          tone === 'surplus' && 'text-[#a08442]',
          tone === 'exact' && 'text-[#198567]',
        )}
      >
        {value}
      </strong>
    </div>
  )
}
