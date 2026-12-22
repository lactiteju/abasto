import { PlusIcon, TruckIcon } from 'lucide-react'
import { useState } from 'react'

import { useSettleRider } from '#/modules/deliveries/hooks/use-delivery-orders'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { EmptyPanel } from '#/modules/inventory/components/empty-panel'
import { WarningInline } from '#/modules/inventory/components/info-blocks'
import {
  ListBody,
  ListHead,
  ListPanel,
  ListTable,
} from '#/modules/inventory/components/list-panel'
import { SectionRow } from '#/modules/inventory/components/section-row'
import { businessDate } from '#/modules/orders/services/clock'
import { DeliveryOutingRow } from '#/modules/outings/components/delivery-outing-row'
import { NewOutingDialog } from '#/modules/outings/components/new-outing-dialog'
import { OutingMap } from '#/modules/outings/components/outing-map'
import { SaleDialogs } from '#/modules/outings/components/sale-dialogs'
import { SaleOutingRow } from '#/modules/outings/components/sale-outing-row'
import { WaitingOrders } from '#/modules/outings/components/waiting-orders'
import { useDeliveryOutings } from '#/modules/outings/hooks/use-delivery-outings'
import { useSaleActions } from '#/modules/outings/hooks/use-sale-actions'
import { outingList } from '#/modules/outings/lib/outing-view'
import type { DeliveryOuting } from '#/modules/outings/services/delivery-outings'
import { useLiveRoutes } from '#/modules/riders/hooks/use-rider-live'
import { newAssignmentBlock } from '#/modules/riders/lib/assign-availability'
import { visitProgress } from '#/modules/riders/lib/live-routes'
import type { RidersOverview } from '#/modules/riders/lib/riders-view'
import type { LiveRoute } from '#/modules/riders/services/rider-live'

const noRoutes: LiveRoute[] = []
const noRuns: DeliveryOuting[] = []

type Props = {
  overview: RidersOverview
  warehouse: { id: string; name: string }
  deliveryEnabled: boolean
  selectedId: string | undefined
  onSelect: (outingId: string | undefined) => void
  onViewOrders: (date?: string) => void
}

/** Both kinds of outing in one list and one live map. */
export function SalidasTab({
  overview,
  warehouse,
  deliveryEnabled,
  selectedId,
  onSelect,
  onViewOrders,
}: Props) {
  const today = businessDate()
  const live = useLiveRoutes(warehouse.id).data ?? noRoutes
  const deliveries = useDeliveryOutings(warehouse.id)
  const runs = deliveries.data ?? noRuns
  const settle = useSettleRider(warehouse.id)
  const [choosing, setChoosing] = useState(false)

  const onRoute = new Set(
    overview.assignments
      .filter(({ status }) => status === 'En ruta')
      .map(({ riderId }) => riderId),
  )
  const freeRiders = overview.riders.filter(
    (rider) => rider.active && !onRoute.has(rider.id),
  )
  const sale = useSaleActions(overview, warehouse.name, onRoute)
  const saleBlock = newAssignmentBlock({
    activeRiders: overview.riders.filter(({ active }) => active).length,
    freeRiders: freeRiders.length,
    products: overview.products.length,
  })
  const origin = overview.warehouseLocation
  const outings = outingList({
    sales: overview.assignments,
    deliveries: runs,
    today,
  })
  const mapped = new Set([
    ...live.map(({ assignmentId }) => assignmentId),
    ...runs.map(({ id }) => id),
  ])
  const selectorOf = (id: string) =>
    origin && mapped.has(id)
      ? () => onSelect(id === selectedId ? undefined : id)
      : undefined

  return (
    <>
      {!overview.cash && (
        <WarningInline className="mt-0 mb-5">
          {onRoute.size > 0
            ? 'La caja de este almacén está cerrada. Puedes asignar, pero para liquidar una salida necesitas abrirla en Ventas.'
            : 'La caja de este almacén está cerrada. Para liquidar una salida necesitarás abrirla en Ventas.'}
        </WarningInline>
      )}
      {deliveryEnabled && (
        <WaitingOrders warehouseId={warehouse.id} onViewOrders={onViewOrders} />
      )}
      {origin && mapped.size > 0 && (
        <OutingMap
          warehouseId={warehouse.id}
          origin={origin}
          live={live}
          runs={runs}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      )}
      <section aria-label="Salidas" className="mb-9">
        <SectionRow
          title="Salidas"
          description="Lo que sigue abierto, las entregas programadas y lo que se liquidó o canceló hoy."
          action={
            <ActionButton tone="primary" onClick={() => setChoosing(true)}>
              <PlusIcon size={19} />
              Nueva salida
            </ActionButton>
          }
        />
        {deliveries.isPending && (
          <p role="status" className="mb-3 text-sm text-ink-muted">
            Cargando entregas…
          </p>
        )}
        {deliveries.isError && (
          <p role="alert" className="mb-3 text-sm text-[#a3173f]">
            No pudimos cargar las entregas de pedidos. Intenta de nuevo.
          </p>
        )}
        {outings.length ? (
          <ListPanel>
            <ListTable>
              <ListHead>
                {['Repartidor', 'Detalle', 'Avance', 'Estado', 'Fecha', '']}
              </ListHead>
              <ListBody>
                {outings.map((outing) => {
                  if (outing.kind === 'entrega') {
                    return (
                      <DeliveryOutingRow
                        key={outing.id}
                        run={outing.run}
                        today={today}
                        selected={outing.id === selectedId}
                        onSelect={selectorOf(outing.id)}
                        settling={settle.pending}
                        onSettle={(riderId) => void settle.settleRider(riderId)}
                        onViewOrders={onViewOrders}
                      />
                    )
                  }
                  const route = live.find(
                    ({ assignmentId }) => assignmentId === outing.id,
                  )
                  return (
                    <SaleOutingRow
                      key={outing.id}
                      assignment={outing.sale}
                      today={today}
                      progress={route ? visitProgress(route) : null}
                      isOwner={overview.canManageRiders}
                      selected={outing.id === selectedId}
                      onSelect={selectorOf(outing.id)}
                      onAction={sale.onAction}
                    />
                  )
                })}
              </ListBody>
            </ListTable>
          </ListPanel>
        ) : (
          !deliveries.isPending && (
            <EmptyPanel
              icon={TruckIcon}
              title="No hay salidas"
              description="Crea una venta en ruta o asigna pedidos a un repartidor y aparecerán aquí."
            />
          )
        )}
      </section>
      {choosing && (
        <NewOutingDialog
          saleBlock={saleBlock}
          deliveryBlock={
            deliveryEnabled
              ? null
              : 'El reparto a domicilio está desactivado. Actívalo en Configuración.'
          }
          onSale={() => {
            setChoosing(false)
            sale.assign()
          }}
          onDelivery={() => {
            setChoosing(false)
            onViewOrders()
          }}
          onClose={() => setChoosing(false)}
        />
      )}
      <SaleDialogs
        open={sale.open}
        overview={overview}
        warehouseName={warehouse.name}
        freeRiders={freeRiders}
        onClose={sale.close}
      />
    </>
  )
}
