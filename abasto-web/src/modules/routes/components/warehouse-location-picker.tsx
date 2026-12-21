import { Suspense, lazy, useState } from 'react'
import { MapPinIcon } from 'lucide-react'

import { useMountedAfterHydration } from '#/components/layout/use-mounted-after-hydration'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { MapPlaceholder } from '#/modules/routes/components/route-map-preview'
import { useRouteActions } from '#/modules/routes/hooks/use-route-actions'

const RouteMap = lazy(() =>
  import('#/modules/routes/components/route-map').then((module) => ({
    default: module.RouteMap,
  })),
)

const mapSize = 'h-[360px] lg:h-[calc(100dvh-20rem)] lg:min-h-[50vh]'

type Chosen = { latitude: number; longitude: number }

/** Lets the user click the map to place the warehouse, then save it. */
export function WarehouseLocationPicker({
  warehouseId,
  warehouseName,
}: {
  warehouseId: string
  warehouseName: string
}) {
  const actions = useRouteActions(warehouseId)
  const browser = useMountedAfterHydration()
  const [chosen, setChosen] = useState<Chosen | null>(null)
  return (
    <div>
      <p className="mb-3 text-sm text-ink-muted">
        Marca en el mapa dónde está el almacén {warehouseName}. Haz clic de
        nuevo para corregir el lugar.
      </p>
      <div className="mb-4">
        <ActionButton
          tone="primary"
          disabled={!chosen || actions.pending}
          onClick={() =>
            chosen &&
            void actions.setLocation(chosen.latitude, chosen.longitude)
          }
        >
          <MapPinIcon size={18} />
          Guardar ubicación
        </ActionButton>
      </div>
      {browser ? (
        <Suspense fallback={<MapPlaceholder className={mapSize} />}>
          <RouteMap
            className={mapSize}
            origin={chosen}
            points={[]}
            path={null}
            onAdd={(latitude, longitude) => setChosen({ latitude, longitude })}
            onMove={() => {}}
          />
        </Suspense>
      ) : (
        <MapPlaceholder className={mapSize} />
      )}
    </div>
  )
}
