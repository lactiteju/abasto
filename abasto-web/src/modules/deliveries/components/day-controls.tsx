import { ChevronLeftIcon, ChevronRightIcon, SparklesIcon } from 'lucide-react'

import { Input } from '#/components/ui/input'
import { addDays } from '#/modules/deliveries/lib/delivery-date'
import { formatPlanDate } from '#/modules/deliveries/lib/plan-view'
import type { PlanTotals } from '#/modules/deliveries/lib/plan-view'
import { formatCents } from '#/modules/pricing/lib/money'
import { ActionButton } from '#/modules/inventory/components/action-button'

const stepButton =
  'flex size-11 shrink-0 items-center justify-center rounded-[9px] border border-[#e8e1e3] bg-white text-[#503f45] hover:bg-[#faf6f1]'

type DayControlsProps = {
  date: string
  onDateChange: (date: string) => void
  totals: PlanTotals
  riders: ReadonlyArray<{ id: string; name: string }>
  selectedRiders: ReadonlySet<string>
  onToggleRider: (riderId: string) => void
  /** A confirmed plan cannot be proposed again. */
  locked: boolean
  hasPlan: boolean
  pending: boolean
  onPropose: () => void
}

/** Date, day summary and rider choice that lead to «Proponer reparto». */
export function DayControls({
  date,
  onDateChange,
  totals,
  riders,
  selectedRiders,
  onToggleRider,
  locked,
  hasPlan,
  pending,
  onPropose,
}: DayControlsProps) {
  return (
    <section
      aria-label="Día de entrega"
      className="grid gap-3 rounded-[12px] border border-[#eee7e0] bg-white p-3.5"
    >
      <div className="flex items-end gap-2">
        <button
          type="button"
          className={stepButton}
          aria-label="Día anterior"
          onClick={() => onDateChange(addDays(date, -1))}
        >
          <ChevronLeftIcon size={18} />
        </button>
        <label className="grid min-w-0 flex-1 gap-1 text-xs font-[650] text-[#503f45]">
          Fecha de entrega
          <Input
            type="date"
            value={date}
            className="h-11 text-sm"
            onChange={(event) =>
              event.target.value && onDateChange(event.target.value)
            }
          />
        </label>
        <button
          type="button"
          className={stepButton}
          aria-label="Día siguiente"
          onClick={() => onDateChange(addDays(date, 1))}
        >
          <ChevronRightIcon size={18} />
        </button>
      </div>
      <p className="text-sm font-[650] text-ink-heading first-letter:uppercase">
        {formatPlanDate(date)}
      </p>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-[10px] bg-[#f6efe6] p-2.5">
          <dt className="text-xs text-ink-muted">Pedidos</dt>
          <dd className="text-lg font-bold text-ink-heading tabular-nums">
            {totals.orders}
          </dd>
        </div>
        <div className="rounded-[10px] bg-[#f6efe6] p-2.5">
          <dt className="text-xs text-ink-muted">Total a cobrar</dt>
          <dd className="text-lg font-bold text-ink-heading tabular-nums">
            {formatCents(totals.totalCents)}
          </dd>
        </div>
      </dl>
      {!locked && (
        <>
          <fieldset className="grid gap-1.5">
            <legend className="mb-1 text-xs font-[650] text-[#503f45]">
              Repartidores que salen
            </legend>
            {riders.length ? (
              riders.map((rider) => (
                <label
                  key={rider.id}
                  className="flex min-h-9 items-center gap-2.5 text-sm text-[#2a1d33]"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-[#5b2a86]"
                    checked={selectedRiders.has(rider.id)}
                    onChange={() => onToggleRider(rider.id)}
                  />
                  {rider.name}
                </label>
              ))
            ) : (
              <p className="text-sm text-ink-muted">
                Este almacén no tiene repartidores activos.
              </p>
            )}
          </fieldset>
          <ActionButton
            tone={hasPlan ? 'secondary' : 'primary'}
            disabled={pending || !selectedRiders.size || !totals.orders}
            onClick={onPropose}
          >
            <SparklesIcon size={18} />
            {hasPlan ? 'Volver a proponer' : 'Proponer reparto'}
          </ActionButton>
        </>
      )}
    </section>
  )
}
