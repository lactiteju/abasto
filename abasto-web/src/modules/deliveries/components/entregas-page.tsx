import { Link, useRouter } from '@tanstack/react-router'
import { TruckIcon } from 'lucide-react'

import { PageHeading } from '#/components/page-heading'
import { EntregasWorkspace } from '#/modules/deliveries/components/entregas-workspace'
import type { EntregasOverview } from '#/modules/deliveries/services/entregas-overview'
import { WarehouseLocationPicker } from '#/modules/routes/components/warehouse-location-picker'

type EntregasPageProps = {
  overview: EntregasOverview
  /** Delivery day shown (URL driven; defaults to the next delivery date). */
  date: string
  runId?: string
  onDateChange: (date: string) => void
  onRunChange: (runId: string | undefined) => void
}

/** Entregas: next-day home delivery orders split among riders on a map. */
export function EntregasPage({
  overview,
  date,
  runId,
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
          <EntregasWorkspace
            // Another warehouse or day starts from a clean selection.
            key={`${warehouse.id}:${date}`}
            warehouse={{ ...warehouse, latitude, longitude }}
            riders={overview.riders}
            date={date}
            onDateChange={onDateChange}
            runId={runId}
            onRunChange={onRunChange}
          />
        )}
      </section>
    </>
  )
}
