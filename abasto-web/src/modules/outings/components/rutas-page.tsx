import { PageHeading } from '#/components/page-heading'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { useDeliveryDays } from '#/modules/deliveries/hooks/use-delivery-orders'
import { waitingTotal } from '#/modules/deliveries/lib/order-list-view'
import type { EntregasOverview } from '#/modules/deliveries/services/entregas-overview'
import { PedidosTab } from '#/modules/outings/components/pedidos-tab'
import { SalidasTab } from '#/modules/outings/components/salidas-tab'
import { tabSearch } from '#/modules/outings/lib/outing-links'
import type { RutasSearch, RutasView } from '#/modules/outings/lib/outing-links'
import type { RidersOverview } from '#/modules/riders/lib/riders-view'
import { RoutesSection } from '#/modules/routes/components/routes-section'

const tabs: Array<{ value: RutasView; label: string }> = [
  { value: 'salidas', label: 'Salidas' },
  { value: 'pedidos', label: 'Pedidos' },
  { value: 'recorridos', label: 'Recorridos' },
]

type Props = {
  riders: RidersOverview
  entregas: EntregasOverview
  search: RutasSearch
  onSearch: (search: RutasSearch) => void
}

/** Rutas: every outing, the delivery orders and the saved recorridos. */
export function RutasPage({ riders, entregas, search, onSearch }: Props) {
  const warehouse = riders.warehouses.find(({ id }) => id === riders.selectedId)
  const heading = (
    <PageHeading
      title="Rutas"
      description="Venta en ruta, entrega de pedidos y los recorridos de tus repartidores."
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
  const { almacen } = search
  const base = almacen ? { almacen } : {}
  return (
    <>
      {heading}
      <Tabs
        value={search.vista ?? 'salidas'}
        onValueChange={(next) => {
          const tab = tabs.find(({ value }) => value === next)
          if (tab) onSearch(tabSearch(almacen, tab.value))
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
              {value === 'pedidos' && (
                <WaitingCount
                  warehouseId={warehouse.id}
                  enabled={entregas.enabled}
                />
              )}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="salidas">
          <SalidasTab
            overview={riders}
            warehouse={warehouse}
            deliveryEnabled={entregas.enabled}
            selectedId={search.salida}
            onSelect={(salida) =>
              onSearch({ ...base, ...(salida ? { salida } : {}) })
            }
            onViewOrders={(fecha) =>
              onSearch({
                ...base,
                vista: 'pedidos',
                ...(fecha ? { fecha } : {}),
              })
            }
          />
        </TabsContent>
        <TabsContent value="pedidos">
          <PedidosTab
            overview={entregas}
            date={search.fecha ?? entregas.defaultDate}
            onDateChange={(fecha) =>
              onSearch({ ...base, vista: 'pedidos', fecha })
            }
            onOuting={(salida) => onSearch({ ...base, salida })}
          />
        </TabsContent>
        <TabsContent value="recorridos">
          <RoutesSection
            warehouseId={warehouse.id}
            routeId={search.ruta}
            onRouteChange={(ruta) =>
              onSearch({
                ...base,
                vista: 'recorridos',
                ...(ruta ? { ruta } : {}),
              })
            }
          />
        </TabsContent>
      </Tabs>
    </>
  )
}

function WaitingCount({
  warehouseId,
  enabled,
}: {
  warehouseId: string
  enabled: boolean
}) {
  const { data } = useDeliveryDays(warehouseId, enabled)
  const total = data ? waitingTotal(data.days) : 0
  if (!total) return null
  return (
    <span className="ml-1.5 min-w-[22px] rounded-full bg-muted px-1.5 py-0.5 text-center text-xs tabular-nums">
      {total}
      <span className="sr-only"> por salir</span>
    </span>
  )
}
