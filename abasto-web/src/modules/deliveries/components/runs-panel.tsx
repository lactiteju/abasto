import { ChevronDownIcon } from 'lucide-react'
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from '@ui-sdk/react/accordion'

import { RunSummary } from '#/modules/deliveries/components/run-summary'
import type { StopMarkActions } from '#/modules/deliveries/components/stop-mark-form'
import { RunStopsList } from '#/modules/deliveries/components/run-stops-list'
import { runTotals, shiftStop } from '#/modules/deliveries/lib/plan-view'
import type { PlanView } from '#/modules/deliveries/services/delivery-plans'
import { formatCents } from '#/modules/pricing/lib/money'
import { ColorDot } from '#/modules/routes/components/route-color-picker'
import { formatKm, formatMinutes } from '#/modules/routes/lib/route-format'

type RunsPanelProps = {
  plan: PlanView
  selectedId: string | undefined
  /** Called with the toggled run id, or undefined to collapse. */
  onSelect: (runId: string | undefined) => void
  disabled: boolean
  onHover: (stopId: string | null) => void
  onReorder: (runId: string, stopIds: string[]) => void
  onMove: (stopId: string, toRunId: string) => void
  marks: StopMarkActions
}

/** One accordion item per rider: color, stops, distance, money to collect. */
export function RunsPanel({
  plan,
  selectedId,
  onSelect,
  disabled,
  onHover,
  onReorder,
  onMove,
  marks,
}: RunsPanelProps) {
  const editable = plan.status === 'Borrador'
  return (
    <Accordion
      value={selectedId ? [selectedId] : []}
      onValueChange={(value) => onSelect(value.at(-1))}
      className="grid gap-2"
    >
      {plan.runs.map((run) => {
        const totals = runTotals(run)
        return (
          <AccordionItem
            key={run.id}
            value={run.id}
            className="rounded-[12px] border border-[#eee7e0] bg-white data-open:border-[#cdbfd8] data-open:shadow-[0_2px_8px_#5b2a8614]"
          >
            <AccordionHeader className="m-0">
              <AccordionTrigger className="flex w-full items-center gap-3 rounded-[12px] px-3.5 py-3 text-left">
                <ColorDot color={run.color} className="size-4" />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate text-[15px] font-[650] text-ink-heading">
                    {run.riderName}
                  </span>
                  <span className="text-xs text-ink-muted">
                    {totals.orders === 1
                      ? '1 parada'
                      : `${totals.orders} paradas`}
                    {run.distanceKm !== null &&
                      ` · ${formatKm(run.distanceKm)} · ${formatMinutes(run.durationMin)}`}
                    {` · Cobrar ${formatCents(totals.totalCents)}`}
                  </span>
                </span>
                <ChevronDownIcon
                  size={18}
                  aria-hidden="true"
                  className="shrink-0 text-[#927981]"
                />
              </AccordionTrigger>
            </AccordionHeader>
            <AccordionPanel className="px-3.5">
              {selectedId === run.id ? (
                <div className="pt-1 pb-3">
                  {!editable && <RunSummary run={run} />}
                  <RunStopsList
                    marks={marks}
                    run={run}
                    otherRuns={plan.runs.filter(({ id }) => id !== run.id)}
                    editable={editable}
                    disabled={disabled}
                    onHover={onHover}
                    onMove={onMove}
                    onShift={(stopId, direction) =>
                      onReorder(
                        run.id,
                        shiftStop(
                          run.stops.map(({ id }) => id),
                          stopId,
                          direction,
                        ),
                      )
                    }
                  />
                </div>
              ) : null}
            </AccordionPanel>
          </AccordionItem>
        )
      })}
    </Accordion>
  )
}
