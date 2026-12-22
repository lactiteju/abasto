import { formatBpsPercent } from '#/modules/executive/lib/format'
import { formatCents } from '#/modules/pricing/lib/money'
import { Delta } from '#/modules/reports/components/delta'
import { Figure, Panel } from '#/modules/reports/components/owner/owner-panel'
import { boxesLabel } from '#/modules/reports/lib/monthly-results-sheet'
import { marginBps } from '#/modules/reports/components/monthly/monthly-format'
import { relativeChangeBps } from '#/modules/reports/lib/owner-series'
import type { MonthlyTotals } from '#/modules/reports/types/monthly-results'

type MonthlyKpisProps = {
  totals: MonthlyTotals
  previous: MonthlyTotals
  /** "octubre": the month the deltas compare with. */
  previousName: string
}

/** Venta, Ganancia, Margen and Cajas, each against the whole previous month. */
export function MonthlyKpis({
  totals,
  previous,
  previousName,
}: MonthlyKpisProps) {
  const hasPrevious = previous.orders > 0
  const note = (change: React.ReactNode) =>
    hasPrevious ? (
      <>
        {change} vs. {previousName}
      </>
    ) : undefined
  const currentBps = marginBps(totals.marginCents, totals.revenueCents)
  const previousMarginBps = marginBps(
    previous.marginCents,
    previous.revenueCents,
  )
  return (
    <Panel
      role="group"
      aria-label="Resumen del mes"
      className="grid grid-cols-2 gap-y-5 py-5 min-[820px]:grid-cols-4 [&>*]:px-[22px] [&>*:nth-child(odd)]:max-[819px]:border-r [&>*:nth-child(odd)]:max-[819px]:border-border min-[820px]:[&>*+*]:border-l min-[820px]:[&>*+*]:border-border"
    >
      <Figure
        label="Venta"
        size="kpi"
        enter={0}
        value={formatCents(totals.revenueCents)}
        note={
          note(
            <Delta
              bps={relativeChangeBps(
                totals.revenueCents,
                previous.revenueCents,
              )}
            />,
          ) ?? `Sin ventas en ${previousName}`
        }
      />
      <Figure
        label="Ganancia"
        size="kpi"
        enter={1}
        tone={totals.marginCents < 0 ? 'negative' : undefined}
        value={formatCents(totals.marginCents)}
        note={note(
          <Delta
            bps={relativeChangeBps(totals.marginCents, previous.marginCents)}
          />,
        )}
      />
      <Figure
        label="Margen"
        size="kpi"
        enter={2}
        value={formatBpsPercent(currentBps)}
        note={note(<Delta bps={currentBps - previousMarginBps} points />)}
      />
      <Figure
        label="Cajas vendidas"
        size="kpi"
        enter={3}
        value={boxesLabel(totals.boxes)}
        note={note(
          <Delta bps={relativeChangeBps(totals.boxes, previous.boxes)} />,
        )}
      />
    </Panel>
  )
}
