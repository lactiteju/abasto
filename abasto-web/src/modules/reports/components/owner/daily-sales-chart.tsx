import { cn } from '#/lib/utils/cn'
import { formatCents } from '#/modules/pricing/lib/money'
import {
  compactPesos,
  niceTicks,
} from '#/modules/reports/components/monthly/monthly-chart-math'
import { Panel } from '#/modules/reports/components/owner/owner-panel'
import { noPreviousSales } from '#/modules/reports/lib/owner-view'
import type { ChartDay } from '#/modules/reports/lib/owner-view'

type DailySalesChartProps = {
  bars: Array<ChartDay>
  /** "semana anterior". */
  comparedWith: string
  /** "14 al 15 dic". */
  previousLabel: string
  /** The previous period had sales: its bars and legend are drawn. */
  hasPrevious: boolean
}

const solid = 'bg-secondary-foreground'
const ghost = 'bg-secondary-foreground/25'

/** "Ventas por día": this period in plum over a soft bar of the previous one. */
export function DailySalesChart({
  bars,
  comparedWith,
  previousLabel,
  hasPrevious,
}: DailySalesChartProps) {
  // A month has too many columns for gaps and every label.
  const dense = bars.length > 7
  const best = Math.max(
    0,
    ...bars.flatMap((bar) => [bar.revenueCents, bar.previousRevenueCents]),
  )
  const { ticks, top } = niceTicks(best)
  const columns = {
    gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))`,
  }
  const gaps = dense ? 'gap-[3px]' : 'gap-1.5 min-[820px]:gap-3.5'
  const todayAt = bars.findIndex((bar) => bar.today)
  const amounts = (bar: ChartDay) =>
    hasPrevious
      ? `${formatCents(bar.revenueCents)} (${comparedWith} ${formatCents(bar.previousRevenueCents)})`
      : formatCents(bar.revenueCents)
  const summary = bars
    .filter((bar) => bar.state !== 'future')
    .map((bar) => `${bar.label} ${amounts(bar)}`)
    .join(', ')
  return (
    <Panel className="flex min-w-0 flex-col px-4 pt-5 pb-4 md:px-[22px]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <h3 className="text-[15px] font-[650] text-ink-figure">
          Ventas por día
        </h3>
        <ul className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
          {hasPrevious ? (
            <>
              <Legend swatch={solid}>Este periodo</Legend>
              <Legend swatch={ghost}>
                {`${comparedWith[0].toUpperCase()}${comparedWith.slice(1)}, ${previousLabel}`}
              </Legend>
            </>
          ) : (
            <li>{`${noPreviousSales(comparedWith)}, ${previousLabel}`}</li>
          )}
        </ul>
      </div>
      <div className="mt-4 grid flex-1 grid-cols-[auto_minmax(0,1fr)] grid-rows-[minmax(190px,1fr)_auto] gap-x-2">
        {/* The invisible labels give the axis column its width. */}
        <div aria-hidden="true" className="relative text-[11px] tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} className="invisible block h-0 whitespace-nowrap">
              {compactPesos(tick)}
            </span>
          ))}
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 translate-y-1/2 leading-none whitespace-nowrap text-muted-foreground"
              style={{ bottom: `${(tick / top) * 100}%` }}
            >
              {compactPesos(tick)}
            </span>
          ))}
        </div>
        <div
          role="img"
          aria-label={`Ventas por día: ${summary}.`}
          className="relative"
        >
          {ticks.map((tick) => (
            <i
              key={tick}
              aria-hidden="true"
              className={cn(
                'absolute inset-x-0 block border-t',
                tick === 0 ? 'border-border' : 'border-row-border',
              )}
              style={{ bottom: `${(tick / top) * 100}%` }}
            />
          ))}
          {/* As tall as the best day against the axis top. */}
          <div
            className={cn('absolute inset-x-0 bottom-0 grid', gaps)}
            style={{ ...columns, height: `${(best / top) * 100}%` }}
          >
            {bars.map((bar) => (
              <div
                key={bar.day}
                title={
                  bar.state === 'future'
                    ? undefined
                    : `${bar.label}: ${amounts(bar)}`
                }
                className={cn(
                  'flex h-full items-end justify-center',
                  !dense && 'gap-0.5',
                )}
              >
                {bar.state !== 'future' && (
                  <>
                    {hasPrevious && (
                      <i
                        className={cn(
                          'block max-w-[24px] flex-1 rounded-t-[4px]',
                          ghost,
                        )}
                        style={{ height: `${bar.previousHeightPercent}%` }}
                      />
                    )}
                    <i
                      className={cn(
                        'block max-w-[32px] flex-1 rounded-t-[4px]',
                        bar.state === 'sold' ? solid : 'bg-input',
                      )}
                      style={{
                        height:
                          bar.state === 'sold'
                            ? `${Math.max(bar.heightPercent, 2)}%`
                            : '2px',
                      }}
                    />
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
        <div
          aria-hidden="true"
          className={cn(
            'col-start-2 mt-[7px] grid text-center leading-tight text-muted-foreground',
            gaps,
            dense ? 'text-[10px]' : 'text-[11px] min-[820px]:text-xs',
          )}
          style={columns}
        >
          {bars.map((bar, index) => (
            <span
              key={bar.day}
              className={cn(
                'flex justify-center',
                dense && 'whitespace-nowrap',
                bar.today && 'font-bold text-ink-figure',
                // Every other day number on a month keeps the axis readable;
                // the neighbours of today give it room.
                dense &&
                  !bar.today &&
                  (index % 2 === 1 ||
                    (todayAt >= 0 && Math.abs(index - todayAt) === 1)) &&
                  'invisible',
              )}
            >
              {bar.label}
            </span>
          ))}
        </div>
      </div>
    </Panel>
  )
}

function Legend({
  swatch,
  children,
}: {
  swatch: string
  children: React.ReactNode
}) {
  return (
    <li className="flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className={cn('size-2.5 rounded-[3px]', swatch)}
      />
      {children}
    </li>
  )
}
