import { useState } from 'react'

import { cn } from '#/lib/utils/cn'
import { ActionButton } from '#/modules/counter/components/action-button'
import { CashCloseDialog } from '#/modules/cash/components/cash-close-dialog'
import { CashHistoryDialog } from '#/modules/cash/components/cash-history-dialog'
import { CashMovementDialog } from '#/modules/cash/components/cash-movement-dialog'
import {
  phoneSummaryLine,
  riderDifferenceLabel,
  summarizeSession,
} from '#/modules/cash/lib/cash-summary'
import { useCashActions } from '#/modules/cash/hooks/use-cash-actions'
import { formatCents } from '#/modules/pricing/lib/money'
import type { CashSessionDetail } from '#/modules/cash/services/cash-sessions'

type CashPanelProps = {
  warehouseId: string
  warehouseName: string
  cash: CashSessionDetail | null
  canViewHistory: boolean
}

type Dialog = 'entry' | 'withdrawal' | 'close' | 'history'

function Figure({
  label,
  value,
  strong = false,
}: {
  label: string
  value: string
  strong?: boolean
}) {
  return (
    <div className="min-w-[120px]">
      <span className="block text-[11px] font-semibold tracking-[0.35px] text-[#947f86]">
        {label}
      </span>
      <strong
        className={cn(
          'text-base font-[650] text-[#3b2251]',
          strong && 'text-xl',
        )}
      >
        {value}
      </strong>
    </div>
  )
}

/** "Caja" of the selected warehouse: open it, see the shift so far, move cash, close it. */
export function CashPanel({
  warehouseId,
  cash,
  canViewHistory,
}: CashPanelProps) {
  const actions = useCashActions(warehouseId)
  const [dialog, setDialog] = useState<Dialog>()
  const [expanded, setExpanded] = useState(false)
  const close = () => setDialog(undefined)
  const summary =
    cash && summarizeSession(cash.session.openingCents, cash.movements)

  return (
    <section
      aria-label="Caja"
      className={cn(
        'mb-5 rounded-xl border p-4 md:p-5',
        cash
          ? 'border-[#f0eae3] bg-white'
          : 'border-[#f1d9a8] bg-[#fdf5e4]',
      )}
    >
      {summary && (
        <div className="flex items-center justify-between gap-3 md:hidden">
          <p className="text-sm font-[650] text-[#3b2251]">
            {phoneSummaryLine(summary.expectedCents)}
          </p>
          <ActionButton
            className="min-h-9 px-3"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? 'Ocultar' : 'Ver caja'}
          </ActionButton>
        </div>
      )}
      <div className={cn(summary && !expanded && 'max-md:hidden')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[17px] font-[650]">
              <span
                aria-hidden
                className={cn(
                  'size-2.5 rounded-full',
                  cash ? 'bg-[#2f9e5b]' : 'bg-[#d08a12]',
                )}
              />
              Caja · {cash ? 'abierta' : 'cerrada'}
            </h2>
            <p className="mt-1 text-[13px] text-[#7d656d]">
              {cash
                ? 'Todo el efectivo de los pedidos entra a esta caja.'
                : 'Ábrela para poder cobrar pedidos.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {cash ? (
              <>
                <ActionButton onClick={() => setDialog('entry')}>
                  Entrada
                </ActionButton>
                <ActionButton onClick={() => setDialog('withdrawal')}>
                  Retiro
                </ActionButton>
                <ActionButton onClick={() => setDialog('close')}>
                  Cerrar caja
                </ActionButton>
              </>
            ) : (
              <ActionButton
                tone="primary"
                disabled={actions.pending}
                onClick={() => actions.open(0)}
              >
                Abrir caja
              </ActionButton>
            )}
            {canViewHistory && (
              <ActionButton onClick={() => setDialog('history')}>
                Historial
              </ActionButton>
            )}
          </div>
        </div>
        {summary && (
          <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
            <Figure
              strong
              label="EFECTIVO ESPERADO"
              value={formatCents(summary.expectedCents)}
            />
            <Figure
              label="APERTURA"
              value={formatCents(summary.openingCents)}
            />
            <Figure label="VENTAS" value={formatCents(summary.salesCents)} />
            <Figure
              label="ENTRADAS"
              value={formatCents(summary.entriesCents)}
            />
            <Figure
              label="RETIROS"
              value={formatCents(summary.withdrawalsCents)}
            />
            {summary.riderDifferenceCents !== 0 && (
              <Figure
                label={riderDifferenceLabel(
                  summary.riderDifferenceCents,
                ).toUpperCase()}
                value={formatCents(summary.riderDifferenceCents)}
              />
            )}
          </div>
        )}
      </div>
      {(dialog === 'entry' || dialog === 'withdrawal') && (
        <CashMovementDialog
          kind={dialog}
          warehouseId={warehouseId}
          availableCents={summary?.expectedCents}
          onClose={close}
        />
      )}
      {/* The close dialog stays up after the close (the drawer is then gone) to show the result. */}
      {dialog === 'close' && (
        <CashCloseDialog
          warehouseId={warehouseId}
          expectedCents={summary?.expectedCents}
          onClose={close}
        />
      )}
      {dialog === 'history' && (
        <CashHistoryDialog warehouseId={warehouseId} onClose={close} />
      )}
    </section>
  )
}
