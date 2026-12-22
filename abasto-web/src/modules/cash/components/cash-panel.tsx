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

const quietButton = 'min-h-10 px-3.5 py-2 text-[13px] max-md:min-h-11'

/** One term of the sum that gives the expected cash; zeros step back. */
function Term({
  sign,
  label,
  cents,
}: {
  sign?: '+' | '−'
  label: string
  cents: number
}) {
  return (
    <div className="flex items-baseline gap-1.5 text-[13px] text-ink-muted max-md:justify-between">
      <dt>
        {sign && <span className="mr-1.5">{sign}</span>}
        {label}
      </dt>
      <dd
        className={cn(
          'tabular-nums',
          cents !== 0 && 'font-[650] text-ink-figure',
        )}
      >
        {formatCents(cents)}
      </dd>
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
        cash ? 'border-panel-border bg-white' : 'border-[#f1d9a8] bg-[#fdf5e4]',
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
          <div className={cn(summary && 'max-md:hidden')}>
            <h2 className="flex items-center gap-2 text-[13px] font-semibold text-ink-row">
              <span
                aria-hidden
                className={cn(
                  'size-2 rounded-full',
                  cash ? 'bg-[#2f9e5b]' : 'bg-[#d08a12]',
                )}
              />
              Caja {cash ? 'abierta' : 'cerrada'}
            </h2>
            <p
              className={cn(
                'mt-1',
                summary
                  ? 'flex flex-wrap items-baseline gap-x-2'
                  : 'text-[13px] text-[#6b5a3a]',
              )}
            >
              {summary ? (
                <>
                  <strong className="text-2xl leading-tight font-bold tracking-[-0.02em] text-ink-figure tabular-nums">
                    {formatCents(summary.expectedCents)}
                  </strong>
                  <span className="text-[13px] text-ink-muted">
                    en efectivo esperado
                  </span>
                </>
              ) : (
                'Ábrela para poder cobrar pedidos.'
              )}
            </p>
          </div>
          <div
            className={cn(
              'flex flex-wrap items-center gap-2',
              summary &&
                'max-md:mt-3 max-md:grid max-md:w-full max-md:grid-cols-2',
            )}
          >
            {canViewHistory && (
              <ActionButton
                variant="ghost"
                className={cn(
                  quietButton,
                  'border-transparent bg-transparent max-md:order-last',
                )}
                onClick={() => setDialog('history')}
              >
                Historial
              </ActionButton>
            )}
            {cash ? (
              <>
                <ActionButton
                  className={quietButton}
                  onClick={() => setDialog('entry')}
                >
                  Entrada
                </ActionButton>
                <ActionButton
                  className={quietButton}
                  onClick={() => setDialog('withdrawal')}
                >
                  Retiro
                </ActionButton>
                <ActionButton
                  className={quietButton}
                  onClick={() => setDialog('close')}
                >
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
          </div>
        </div>
        {summary && (
          <dl className="mt-4 flex flex-col gap-x-5 gap-y-2 border-t border-row-border pt-3.5 md:flex-row md:flex-wrap">
            <Term label="Apertura" cents={summary.openingCents} />
            <Term sign="+" label="Ventas" cents={summary.salesCents} />
            <Term sign="+" label="Entradas" cents={summary.entriesCents} />
            <Term sign="−" label="Retiros" cents={summary.withdrawalsCents} />
            {summary.riderDifferenceCents !== 0 && (
              <Term
                sign={summary.riderDifferenceCents < 0 ? '−' : '+'}
                label={riderDifferenceLabel(summary.riderDifferenceCents)}
                cents={Math.abs(summary.riderDifferenceCents)}
              />
            )}
          </dl>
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
