import { CalendarDaysIcon, LayoutDashboardIcon, TruckIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

import { cn } from '#/lib/utils/cn'
import { focusRing } from '#/modules/reports/components/report-buttons'
import type { MonthlySearch } from '#/modules/reports/lib/monthly-search'

type ReportViewSwitchProps = {
  value: 'tablero' | 'resultados' | 'repartos'
  /** Merges the view into the URL; "tablero" is the absence of `vista`. */
  onChange: (patch: Partial<MonthlySearch>) => void
}

const views: Array<{
  value: ReportViewSwitchProps['value']
  label: string
  icon: LucideIcon
}> = [
  { value: 'tablero', label: 'Tablero', icon: LayoutDashboardIcon },
  { value: 'resultados', label: 'Resultados del mes', icon: CalendarDaysIcon },
  { value: 'repartos', label: 'Repartos', icon: TruckIcon },
]

/** "Tablero | Resultados del mes | Repartos": the views of /reportes. */
export function ReportViewSwitch({ value, onChange }: ReportViewSwitchProps) {
  return (
    <div
      role="group"
      aria-label="Vista del reporte"
      className="mb-5 flex max-w-full gap-3 overflow-x-auto overflow-y-hidden border-b border-panel-border [scrollbar-width:none] md:gap-6 [&::-webkit-scrollbar]:hidden"
    >
      {views.map((view) => (
        <button
          key={view.value}
          type="button"
          aria-pressed={value === view.value}
          onClick={() =>
            onChange({
              vista: view.value === 'tablero' ? undefined : view.value,
            })
          }
          className={cn(
            focusRing,
            'relative flex min-h-11 flex-none items-center gap-1.5 pb-1 text-sm whitespace-nowrap focus-visible:ring-inset md:gap-2 md:px-0.5',
            value === view.value
              ? 'font-[650] text-ink-heading after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:rounded-t-[3px] after:bg-ring'
              : 'font-[550] text-muted-foreground hover:text-ink-heading',
          )}
        >
          <view.icon size={17} aria-hidden />
          {view.label}
        </button>
      ))}
    </div>
  )
}
