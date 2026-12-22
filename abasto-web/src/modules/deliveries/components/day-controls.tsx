import { Input } from '#/components/ui/input'
import { cn } from '#/lib/utils/cn'
import { dayChips } from '#/modules/deliveries/lib/order-list-view'
import type { DayChip } from '#/modules/deliveries/lib/order-list-view'
import { formatPlanDate } from '#/modules/deliveries/lib/plan-view'
import type { DeliveryDays } from '#/modules/deliveries/services/delivery-days'

type DayControlsProps = {
  days: DeliveryDays
  date: string
  onDateChange: (date: string) => void
}

/** Days with open orders as one-press chips, and a date field for any other day. */
export function DayControls({ days, date, onDateChange }: DayControlsProps) {
  return (
    <section
      aria-label="Día de entrega"
      className="mb-5 flex flex-wrap items-center gap-2"
    >
      {dayChips(days, date).map((chip) => (
        <button
          key={chip.date}
          type="button"
          aria-pressed={chip.selected}
          aria-label={chipName(chip)}
          onClick={() => onDateChange(chip.date)}
          className={cn(
            'inline-flex min-h-11 items-center gap-2 rounded-[9px] border border-[#e8e1e3] bg-white px-3.5 text-sm font-[550] text-[#503f45] transition-colors outline-none hover:bg-[#faf6f1] focus-visible:ring-3 focus-visible:ring-ring/50',
            chip.late && 'border-[#efc9c4] text-[#a1372e]',
            chip.selected &&
              'border-[#5b2a86] bg-[#f3edf8] font-[650] text-ink-heading hover:bg-[#f3edf8]',
          )}
        >
          {chip.label}
          {chip.waiting > 0 && (
            <span
              className={cn(
                'min-w-[22px] rounded-full bg-muted px-1.5 py-0.5 text-center text-xs tabular-nums',
                chip.late && 'bg-status-red-bg text-status-red',
              )}
            >
              {chip.waiting}
            </span>
          )}
        </button>
      ))}
      <Input
        type="date"
        aria-label="Otro día de entrega"
        value={date}
        className="h-11 w-40 bg-white text-sm"
        onChange={(event) =>
          event.target.value && onDateChange(event.target.value)
        }
      />
    </section>
  )
}

function chipName({ date, waiting, out, late }: DayChip) {
  const parts = [
    late ? 'atrasado' : null,
    waiting ? `${waiting} por salir` : null,
    out ? `${out} con repartidor` : null,
  ].filter(Boolean)
  return `${formatPlanDate(date)}: ${parts.join(', ') || 'sin pedidos abiertos'}`
}
