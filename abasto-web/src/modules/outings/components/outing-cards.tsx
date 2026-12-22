import { CarFrontIcon, TriangleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { cn } from '#/lib/utils/cn'
import { runSignal } from '#/modules/deliveries/lib/live-view'
import { progressLabel } from '#/modules/deliveries/lib/plan-view'
import { runSummary } from '#/modules/deliveries/lib/stop-marks'
import { SALE_COLOR, outingKindLabel } from '#/modules/outings/lib/outing-view'
import type { DeliveryOuting } from '#/modules/outings/services/delivery-outings'
import { formatCents } from '#/modules/pricing/lib/money'
import { visitProgress } from '#/modules/riders/lib/live-routes'
import type { LiveRoute } from '#/modules/riders/services/rider-live'
import { ColorDot } from '#/modules/routes/components/route-color-picker'
import { formatKm, formatMinutes } from '#/modules/routes/lib/route-format'

type Props = {
  live: ReadonlyArray<LiveRoute>
  runs: ReadonlyArray<DeliveryOuting>
  positions: Parameters<typeof runSignal>[1]
  now: Date
  selectedId: string | undefined
  onSelect: (outingId: string | undefined) => void
}

export function OutingCards({
  live,
  runs,
  positions,
  now,
  selectedId,
  onSelect,
}: Props) {
  const card = (
    outing: { id: string; riderId: string; riderName: string; color: string },
    progress: string | null,
    detail: ReactNode,
  ) => {
    const signal = runSignal(outing.riderId, positions, now)
    const active = outing.id === selectedId
    return (
      <button
        key={outing.id}
        type="button"
        aria-pressed={active}
        onClick={() => onSelect(active ? undefined : outing.id)}
        className={cn(
          'grid gap-1.5 rounded-[12px] border bg-white p-3.5 text-left',
          active ? 'border-[#5b2a86]' : 'border-[#eee7e0]',
        )}
      >
        <span className="flex items-center gap-2 text-sm font-[650] text-ink-heading">
          <ColorDot color={outing.color} />
          <CarFrontIcon size={16} aria-hidden="true" />
          {outing.riderName}
          {progress && <span className="ml-auto tabular-nums">{progress}</span>}
        </span>
        <span className="text-xs text-ink-muted">{detail}</span>
        <span
          className={cn(
            'flex items-center gap-1.5 text-xs',
            signal.stale ? 'font-[650] text-[#7d5a14]' : 'text-ink-muted',
          )}
        >
          {signal.stale && <TriangleAlertIcon size={14} aria-hidden="true" />}
          Última señal: {signal.label}
          {signal.stale && ' · sin señal reciente'}
        </span>
      </button>
    )
  }
  return (
    <div className="grid content-start gap-3 lg:max-h-[460px] lg:overflow-y-auto lg:pr-1">
      {live.map((outing) =>
        card(
          {
            id: outing.assignmentId,
            riderId: outing.riderId,
            riderName: outing.riderName,
            color: outing.route?.color ?? SALE_COLOR,
          },
          visitProgress(outing),
          `${outingKindLabel.venta} · ${outing.route?.name ?? 'Sin recorrido asignado'}`,
        ),
      )}
      {runs.map((run) => {
        const summary = runSummary(run.stops)
        const path =
          run.distanceKm !== null && run.durationMin !== null
            ? `${formatKm(run.distanceKm)} · ${formatMinutes(run.durationMin)} · `
            : ''
        return card(
          run,
          progressLabel(run),
          `${outingKindLabel.entrega} · ${path}Efectivo reportado ${formatCents(summary.reportedCents)} de ${formatCents(summary.expectedCents)}`,
        )
      })}
    </div>
  )
}
