import { Link, useRouter } from '@tanstack/react-router'
import { TruckIcon } from 'lucide-react'

import { PageHeading } from '#/components/page-heading'
import { DayControls } from '#/modules/deliveries/components/day-controls'
import { DeliveryMapTab } from '#/modules/deliveries/components/delivery-map-tab'
import { DeliveryOrdersTab } from '#/modules/deliveries/components/delivery-orders-tab'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
import type { EntregasOverview } from '#/modules/deliveries/services/entregas-overview'
import { WarehouseLocationPicker } from '#/modules/routes/components/warehouse-location-picker'

export type EntregasView = 'pedidos' | 'mapa'

const tabs: Array<{ value: EntregasView; label: string }> = [
  { value: 'pedidos', label: 'Pedidos' },
  { value: 'mapa', label: 'Mapa' },
]

type EntregasPageProps = {
  overview: EntregasOverview
  /** Delivery day shown (URL driven; defaults to the next delivery date). */
  date: string
  runId?: string
  view?: EntregasView
  onViewChange: (view: EntregasView) => void
  onDateChange: (date: string) => void
  onRunChange: (runId: string | undefined) => void
}

/** Entregas: next-day home delivery orders split among riders on a map. */
export function EntregasPage({
  overview,
  date,
  runId,
  view = 'pedidos',
  onViewChange,
  onDateChange,
  onRunChange,
}: EntregasPageProps) {
  const router = useRouter()
  const { warehouse } = overview
  const heading = (
    <PageHeading
      title="Entregas"
      description="Reparte los pedidos a domicilio de un día entre tus repartidores, con la ruta más corta para cada uno."
    />
  )
  if (!warehouse) {
    return (
      <>
        {heading}
        <p className="text-sm text-ink-muted">
          Aún no tienes almacenes asignados.
        </p>
      </>
    )
  }
  if (!overview.enabled) {
    return (
      <>
        {heading}
        <div className="max-w-xl rounded-[12px] border border-dashed border-[#e6dfeb] bg-white p-5 text-sm text-ink-muted">
          <TruckIcon size={20} aria-hidden="true" className="mb-2" />
          <p className="mb-1 font-[650] text-ink-heading">
            El reparto a domicilio está desactivado.
          </p>
          Activa el reparto a domicilio en{' '}
          <Link to="/configuracion" className="font-[650] text-ink-link">
            Configuración
          </Link>{' '}
          para recibir pedidos y planear entregas.
        </div>
      </>
    )
  }
  const { latitude, longitude } = warehouse
  return (
    <>
      {heading}
      <section aria-label="Entregas">
        {latitude === null || longitude === null ? (
          <WarehouseLocationPicker
            warehouseId={warehouse.id}
            warehouseName={warehouse.name}
            onSaved={() => void router.invalidate()}
          />
        ) : (
          <Tabs
            value={view}
            onValueChange={(next) => {
              if (next === 'pedidos' || next === 'mapa') onViewChange(next)
            }}
            className="flex-col gap-0"
          >
            <TabsList
              variant="line"
              className="mb-5 h-12 w-full justify-start gap-[22px] rounded-none border-b border-panel-border p-0 md:mb-[25px] md:gap-[26px]"
            >
              {tabs.map(({ value, label }) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="h-full flex-none rounded-none border-0 px-0.5 pt-0 pb-[13px] text-sm font-[550] text-ink-faint data-selected:font-[650] data-selected:text-ink-heading after:inset-x-0 after:-bottom-px after:h-[3px] after:rounded-t-[3px] after:bg-ring data-selected:after:opacity-100"
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <DayControls date={date} onDateChange={onDateChange} />
            <TabsContent value="pedidos">
              <DeliveryOrdersTab
                key={`${warehouse.id}:${date}`}
                warehouseId={warehouse.id}
                date={date}
                riders={overview.riders}
              />
            </TabsContent>
            <TabsContent value="mapa">
              <DeliveryMapTab
                key={`${warehouse.id}:${date}`}
                warehouse={{ ...warehouse, latitude, longitude }}
                date={date}
                runId={runId}
                onRunChange={onRunChange}
              />
            </TabsContent>
          </Tabs>
        )}
      </section>
    </>
  )
}
