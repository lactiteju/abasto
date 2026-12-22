import { formatBpsPercent } from '#/modules/executive/lib/format'
import type { WarehouseMetrics } from '#/modules/executive/types/profitability'
import { formatCents } from '#/modules/pricing/lib/money'
import { Delta } from '#/modules/reports/components/delta'
import { Figure, Panel } from '#/modules/reports/components/owner/owner-panel'
import { relativeChangeBps } from '#/modules/reports/lib/owner-series'
import { noPreviousSales } from '#/modules/reports/lib/owner-view'

type PeriodKpisProps = {
  current: WarehouseMetrics
  previous: WarehouseMetrics
  /** "semana anterior". */
  comparedWith: string
}

/** Ventas, Utilidad bruta, Margen and Tickets, each against the previous period. */
export function PeriodKpis({
  current,
  previous,
  comparedWith,
}: PeriodKpisProps) {
  const hasPrevious = previous.tickets > 0
  const note = (bps: number | null, points?: boolean) => {
    if (!hasPrevious || bps === null) return undefined
    return (
      <>
        <Delta bps={bps} points={points} /> vs. {comparedWith}
      </>
    )
  }
  const change = (pick: (metrics: WarehouseMetrics) => number) =>
    relativeChangeBps(pick(current), pick(previous))
  const ticketsBps = change((m) => m.tickets)
  return (
    <Panel
      role="group"
      aria-label="Resumen del periodo"
      className="grid grid-cols-2 gap-y-5 py-5 min-[820px]:grid-cols-4 [&>*]:px-3.5 min-[820px]:[&>*]:px-[22px] [&>*:nth-child(odd)]:max-[819px]:border-r [&>*:nth-child(odd)]:max-[819px]:border-border min-[820px]:[&>*+*]:border-l min-[820px]:[&>*+*]:border-border"
    >
      <Figure
        label="Ventas"
        size="kpi"
        enter={0}
        value={formatCents(current.revenueCents)}
        note={
          hasPrevious
            ? note(change((m) => m.revenueCents))
            : // Said once: the other figures stay quiet.
              noPreviousSales(comparedWith)
        }
      />
      <Figure
        label="Utilidad bruta"
        size="kpi"
        enter={1}
        tone={current.marginCents < 0 ? 'negative' : undefined}
        value={formatCents(current.marginCents)}
        note={note(change((m) => m.marginCents))}
      />
      <Figure
        label="Margen"
        size="kpi"
        enter={2}
        value={formatBpsPercent(current.marginBps)}
        note={note(
          current.marginBps === null || previous.marginBps === null
            ? null
            : current.marginBps - previous.marginBps,
          true,
        )}
      />
      <Figure
        label="Tickets"
        size="kpi"
        enter={3}
        value={current.tickets.toLocaleString('es-MX')}
        note={
          <>
            {hasPrevious && ticketsBps !== null && (
              <>
                <Delta bps={ticketsBps} /> ·{' '}
              </>
            )}
            {/* The amount never leaves its word. */}
            {`promedio\u00a0${formatCents(current.averageTicketCents)}`}
          </>
        }
      />
    </Panel>
  )
}
