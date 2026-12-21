import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react'

import { StopMarkForm } from '#/modules/deliveries/components/stop-mark-form'
import type { StopMarkActions } from '#/modules/deliveries/components/stop-mark-form'
import { NativeSelect } from '#/components/native-select'
import { cn } from '#/lib/utils/cn'
import { changeDue } from '#/modules/deliveries/lib/plan-view'
import type {
  PlanRunView,
  PlanStopView,
} from '#/modules/deliveries/services/delivery-plans'
import { formatCents } from '#/modules/pricing/lib/money'

const stopStatusTone: Record<PlanStopView['status'], string> = {
  Pendiente: 'bg-[#f6efe6] text-[#503f45]',
  Entregado: 'bg-[#e9f4ef] text-[#2f6b5a]',
  'No entregado': 'bg-[#fbeae7] text-[#a3173f]',
}

const iconButton =
  'flex size-8 items-center justify-center rounded-[8px] border border-[#e8e1e3] bg-white text-[#503f45] hover:bg-[#faf6f1] disabled:opacity-40 disabled:hover:bg-white'

type RunStopsListProps = {
  run: PlanRunView
  /** The other runs of the plan: where a stop can be moved to. */
  otherRuns: ReadonlyArray<PlanRunView>
  /** Draft plans can be edited; a confirmed plan only shows statuses. */
  editable: boolean
  disabled: boolean
  onHover: (stopId: string | null) => void
  onShift: (stopId: string, direction: -1 | 1) => void
  onMove: (stopId: string, toRunId: string) => void
  marks: StopMarkActions
}

/** Stops of one run in visiting order, with move and reorder controls. */
export function RunStopsList({
  run,
  otherRuns,
  editable,
  disabled,
  onHover,
  onShift,
  onMove,
  marks,
}: RunStopsListProps) {
  if (!run.stops.length) {
    return (
      <p className="rounded-[12px] border border-dashed border-[#e6dfeb] bg-white p-4 text-sm text-ink-muted">
        Este repartidor no tiene pedidos. Mueve alguno desde otro repartidor.
      </p>
    )
  }
  return (
    <ol className="grid gap-2">
      {run.stops.map((stop, index) => {
        const change = changeDue(stop)
        return (
          <li
            key={stop.id}
            onMouseEnter={() => onHover(stop.id)}
            onMouseLeave={() => onHover(null)}
            className="grid gap-2 rounded-[10px] border border-[#eee7e0] bg-white p-2.5"
          >
            <div className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                style={{ backgroundColor: run.color }}
                className="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
              >
                {index + 1}
              </span>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <span className="truncate text-sm font-[650] text-ink-heading">
                  {stop.customerName}
                </span>
                <span className="text-xs text-ink-muted">{stop.address}</span>
                <span className="text-xs text-[#503f45]">
                  Cobrar {formatCents(stop.totalCents)}
                  {change !== null && ` · Cambio ${formatCents(change)}`}
                </span>
              </div>
              {!editable && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-[650] whitespace-nowrap',
                    stopStatusTone[stop.status],
                  )}
                >
                  {stop.status === 'Entregado' && !stop.settledAt
                    ? 'Entregado · sin cobrar'
                    : stop.status}
                </span>
              )}
            </div>
            {!editable && stop.status === 'No entregado' && stop.reason && (
              <p className="text-xs text-[#a3173f]">
                {stop.reason}
                {stop.resolution === 'Reprogramado' && ' · Reprogramado'}
                {stop.resolution === 'Cancelado' && ' · Cancelado'}
              </p>
            )}
            {!editable && stop.status === 'Pendiente' && (
              <StopMarkForm stop={stop} disabled={disabled} {...marks} />
            )}
            {editable && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Subir la parada ${index + 1}`}
                  disabled={disabled || index === 0}
                  onClick={() => onShift(stop.id, -1)}
                >
                  <ArrowUpIcon size={16} />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Bajar la parada ${index + 1}`}
                  disabled={disabled || index === run.stops.length - 1}
                  onClick={() => onShift(stop.id, 1)}
                >
                  <ArrowDownIcon size={16} />
                </button>
                <NativeSelect
                  aria-label={`Mover el pedido de ${stop.customerName} a otro repartidor`}
                  className="min-w-0 flex-1"
                  size="sm"
                  disabled={disabled || !otherRuns.length}
                  value=""
                  placeholder="Mover a…"
                  onChange={(event) =>
                    event.target.value && onMove(stop.id, event.target.value)
                  }
                >
                  <option value="" disabled>
                    Mover a…
                  </option>
                  {otherRuns.map((other) => (
                    <option key={other.id} value={other.id}>
                      {other.riderName}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}
