import type { ReactNode } from 'react'

import { cn } from '#/lib/utils/cn'
import { Panel } from '#/modules/reports/components/owner/owner-panel'

type DashboardLayoutProps = {
  /** Set when the period had no sales: replaces figures, chart and breakdown. */
  emptyText?: string
  kpis: ReactNode
  /** Null for a single day. */
  chart: ReactNode
  control: ReactNode
  breakdown: ReactNode
  /** "Today" cards beside the chart. */
  top: ReactNode
  topLabel?: string
  /** "Today" cards beside the breakdown. */
  bottom: ReactNode
}

const columns =
  'grid grid-cols-[minmax(0,1fr)] gap-5 min-[1180px]:grid-cols-[minmax(0,1fr)_352px]'

/** The single flow of the dashboard, shared by owner and manager. */
export function DashboardLayout({
  emptyText,
  kpis,
  chart,
  control,
  breakdown,
  top,
  topLabel,
  bottom,
}: DashboardLayoutProps) {
  const Top = topLabel ? 'section' : 'div'
  if (emptyText) {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <Panel className="px-[22px] py-5 text-sm text-muted-foreground">
          {emptyText}
        </Panel>
        <Top
          aria-label={topLabel}
          className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-5"
        >
          {top}
          {bottom}
        </Top>
        {control}
      </div>
    )
  }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      {kpis}
      <div className={chart ? columns : 'grid grid-cols-[minmax(0,1fr)]'}>
        {chart}
        <Top
          aria-label={topLabel}
          className={cn(
            'min-w-0 gap-5',
            chart
              ? // The last card grows to the height of the chart.
                'flex flex-col [&>*:last-child]:flex-1'
              : 'grid min-[820px]:auto-cols-fr min-[820px]:grid-flow-col',
          )}
        >
          {top}
        </Top>
      </div>
      {control}
      <div className={cn(columns, 'items-start')}>
        {breakdown}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-5">
          {bottom}
        </div>
      </div>
    </div>
  )
}
