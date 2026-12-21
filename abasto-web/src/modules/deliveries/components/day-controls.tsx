import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'

import { Input } from '#/components/ui/input'
import { addDays } from '#/modules/deliveries/lib/delivery-date'
import { formatPlanDate } from '#/modules/deliveries/lib/plan-view'

const stepButton =
  'flex size-11 shrink-0 items-center justify-center rounded-[9px] border border-[#e8e1e3] bg-white text-[#503f45] hover:bg-[#faf6f1]'

type DayControlsProps = {
  date: string
  onDateChange: (date: string) => void
}

/** Delivery day picker shared by both tabs. */
export function DayControls({ date, onDateChange }: DayControlsProps) {
  return (
    <section
      aria-label="Día de entrega"
      className="mb-4 flex flex-wrap items-end gap-3"
    >
      <button
        type="button"
        className={stepButton}
        aria-label="Día anterior"
        onClick={() => onDateChange(addDays(date, -1))}
      >
        <ChevronLeftIcon size={18} />
      </button>
      <label className="grid gap-1 text-xs font-[650] text-[#503f45]">
        Fecha de entrega
        <Input
          type="date"
          value={date}
          className="h-11 w-44 text-sm"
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
      <p className="pb-3 text-sm font-[650] text-ink-heading first-letter:uppercase">
        {formatPlanDate(date)}
      </p>
    </section>
  )
}
