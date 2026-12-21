import { runSummary } from '#/modules/deliveries/lib/stop-marks'
import type { PlanRunView } from '#/modules/deliveries/services/delivery-plans'
import { formatCents } from '#/modules/pricing/lib/money'

/** Closing figures of a confirmed run: statuses and reported vs collected cash. */
export function RunSummary({ run }: { run: PlanRunView }) {
  const summary = runSummary(run.stops)
  const diff = summary.reportedCents - summary.expectedCents
  return (
    <dl
      aria-label={`Resumen de ${run.riderName}`}
      className="mb-2 grid grid-cols-3 gap-2 text-xs"
    >
      <div className="rounded-[8px] bg-[#e9f4ef] p-2">
        <dt className="text-ink-muted">Entregados</dt>
        <dd className="text-base font-bold text-[#2f6b5a] tabular-nums">
          {summary.delivered}
        </dd>
      </div>
      <div className="rounded-[8px] bg-[#fbeae7] p-2">
        <dt className="text-ink-muted">No entregados</dt>
        <dd className="text-base font-bold text-[#a3173f] tabular-nums">
          {summary.failed}
        </dd>
      </div>
      <div className="rounded-[8px] bg-[#f6efe6] p-2">
        <dt className="text-ink-muted">Pendientes</dt>
        <dd className="text-base font-bold text-ink-heading tabular-nums">
          {summary.pending}
        </dd>
      </div>
      <div className="col-span-3 grid gap-0.5 rounded-[8px] border border-[#eee7e0] p-2 text-[#503f45]">
        <span>
          Efectivo reportado:{' '}
          <strong className="tabular-nums">
            {formatCents(summary.reportedCents)}
          </strong>
          {' · '}Cobrado en caja:{' '}
          <strong className="tabular-nums">
            {formatCents(summary.collectedCents)}
          </strong>
        </span>
        {summary.delivered > 0 && diff !== 0 && (
          <span className="text-[#7d5a14]">
            El repartidor reportó {formatCents(Math.abs(diff))}{' '}
            {diff > 0 ? 'de más' : 'de menos'} frente al total entregado.
          </span>
        )}
        {summary.unsettled > 0 && (
          <span className="text-[#7d5a14]">
            {summary.unsettled === 1
              ? '1 entrega espera la caja abierta para cobrarse.'
              : `${summary.unsettled} entregas esperan la caja abierta para cobrarse.`}
          </span>
        )}
      </div>
    </dl>
  )
}
