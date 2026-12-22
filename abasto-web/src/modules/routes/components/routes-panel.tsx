import { ChevronDownIcon, PlusIcon, RouteIcon } from 'lucide-react'
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from '@ui-sdk/react/accordion'
import type { ReactNode } from 'react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { ColorDot } from '#/modules/routes/components/route-color-picker'
import { formatKm, formatMinutes } from '#/modules/routes/lib/route-format'
import type { RouteSummary } from '#/modules/routes/server/routes-overview'

type RoutesPanelProps = {
  routes: ReadonlyArray<RouteSummary>
  riders: ReadonlyArray<{ id: string; name: string }>
  selectedId: string | undefined
  /** Called with the toggled route id, or undefined to collapse. */
  onSelect: (routeId: string | undefined) => void
  /** Header slot: "Nuevo recorrido" button or the inline form. */
  creating: boolean
  onNew: () => void
  newForm: ReactNode
  /** Body of the expanded route. */
  renderBody: (route: RouteSummary) => ReactNode
  /** Archived routes (restore only). */
  archived: ReactNode
}

/** Side panel: inline new-route form and one accordion item per route. */
export function RoutesPanel({
  routes,
  riders,
  selectedId,
  onSelect,
  creating,
  onNew,
  newForm,
  renderBody,
  archived,
}: RoutesPanelProps) {
  const riderName = (id: string | null) =>
    riders.find((rider) => rider.id === id)?.name
  return (
    <div className="grid content-start gap-3">
      {creating ? (
        newForm
      ) : (
        <ActionButton tone="primary" onClick={onNew}>
          <PlusIcon size={19} />
          Nuevo recorrido
        </ActionButton>
      )}
      {routes.length ? (
        <Accordion
          value={selectedId ? [selectedId] : []}
          onValueChange={(value) => onSelect(value.at(-1))}
          className="grid gap-2"
        >
          {routes.map((route) => (
            <AccordionItem
              key={route.id}
              value={route.id}
              className="rounded-[12px] border border-[#eee7e0] bg-white data-open:border-[#cdbfd8] data-open:shadow-[0_2px_8px_#5b2a8614]"
            >
              <AccordionHeader className="m-0">
                <AccordionTrigger className="flex w-full items-center gap-3 rounded-[12px] px-3.5 py-3 text-left">
                  <ColorDot color={route.color} className="size-4" />
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="truncate text-[15px] font-[650] text-ink-heading">
                      {route.name}
                    </span>
                    <span className="text-xs text-ink-muted">
                      <span className="whitespace-nowrap">
                        {route.distanceKm === null
                          ? 'Sin calcular'
                          : `${formatKm(route.distanceKm)} · ${formatMinutes(route.durationMin)}`}
                      </span>
                      {' · '}
                      {riderName(route.defaultRiderId) ?? 'Sin repartidor'}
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
                {selectedId === route.id ? renderBody(route) : null}
              </AccordionPanel>
            </AccordionItem>
          ))}
        </Accordion>
      ) : (
        !creating && (
          <div className="rounded-[12px] border border-dashed border-[#e6dfeb] bg-white p-5 text-sm text-ink-muted">
            <RouteIcon size={20} aria-hidden="true" className="mb-2" />
            Aún no hay recorridos. Crea el primero y marca en el mapa los
            lugares por donde pasa el repartidor; calculamos el trazo más
            rápido.
          </div>
        )
      )}
      {archived}
    </div>
  )
}
