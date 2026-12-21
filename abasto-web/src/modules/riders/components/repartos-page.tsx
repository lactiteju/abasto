import { useState } from 'react'
import { toast } from 'sonner'

import { PageHeading } from '#/components/page-heading'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#/components/ui/tabs'
import { RoutesSection } from '#/modules/routes/components/routes-section'
import { LiveRoutesPanel } from '#/modules/riders/components/live-routes-panel'
import { UnsettledDeliveries } from '#/modules/deliveries/components/unsettled-deliveries'
import { WarningInline } from '#/modules/inventory/components/info-blocks'
import { AssignmentProductsDialog } from '#/modules/riders/components/assignment-products-dialog'
import { AssignmentsSection } from '#/modules/riders/components/assignments-section'
import { printLoadNote } from '#/modules/riders/hooks/use-load-note'
import { printSettlementNote } from '#/modules/riders/hooks/use-settlement-note'
import { RidersCatalog } from '#/modules/riders/components/riders-catalog'
import { AssignDialog } from '#/modules/riders/forms/assign-dialog'
import { CancelAssignmentDialog } from '#/modules/riders/forms/cancel-assignment-dialog'
import { EditLoadDialog } from '#/modules/riders/forms/edit-load-dialog'
import { RiderAccessDialog } from '#/modules/riders/forms/rider-access-dialog'
import { RiderDialog } from '#/modules/riders/forms/rider-dialog'
import { SettleDialog } from '#/modules/riders/forms/settle-dialog'
import {
  prefillFromSettlement,
  prefillNotices,
  prepareNextBlock,
} from '#/modules/riders/lib/next-assignment'
import { newAssignmentBlock } from '#/modules/riders/lib/assign-availability'
import { useBusiness } from '#/modules/business/hooks/use-business'
import type { RidersOverview } from '#/modules/riders/lib/riders-view'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'
import type { Rider } from '#/modules/riders/services/riders'

export type RepartosView = 'repartos' | 'rutas'

type RepartosPageProps = {
  overview: RidersOverview
  /** Open tab; driven by the URL so back/forward and links work. */
  view?: RepartosView
  /** Route open in the «Rutas» tab (URL driven). */
  routeId?: string
  onViewChange?: (view: RepartosView) => void
  onRouteChange?: (routeId: string | undefined) => void
}

type Open =
  | { kind: 'assign' }
  | { kind: 'rider'; rider?: Rider }
  | { kind: 'access'; rider: Rider }
  | { kind: 'view'; assignment: AssignmentDetail }
  | { kind: 'settle'; assignment: AssignmentDetail }
  | { kind: 'cancel'; assignment: AssignmentDetail }
  | { kind: 'recharge'; assignment: AssignmentDetail }
  | { kind: 'edit'; assignment: AssignmentDetail }
  | { kind: 'next'; assignment: AssignmentDetail }
  | { kind: 'editSettlement'; assignment: AssignmentDetail }

/** «Nuevo reparto» for the same rider, prefilled with what came back. */
function NextAssignmentDialog({
  assignment,
  riders,
  routes,
  products,
  onClose,
}: {
  assignment: AssignmentDetail
  riders: ReadonlyArray<Rider>
  routes: RidersOverview['routes']
  products: RidersOverview['products']
  onClose: () => void
}) {
  const prefill = prefillFromSettlement(assignment.lines, products)
  const notices = prefillNotices(prefill)
  return (
    <AssignDialog
      key={assignment.id}
      riders={riders}
      routes={routes}
      initialRouteId={assignment.routeId}
      products={products}
      initialRiderId={assignment.riderId}
      initialLines={prefill.lines}
      notices={notices}
      onClose={onClose}
    />
  )
}

const tabs: Array<{ value: RepartosView; label: string }> = [
  { value: 'repartos', label: 'Repartos' },
  { value: 'rutas', label: 'Rutas' },
]

/** Repartos: stock loaned to delivery riders for the day, settled at night. */
export function RepartosPage({
  overview,
  view = 'repartos',
  routeId,
  onViewChange,
  onRouteChange,
}: RepartosPageProps) {
  const business = useBusiness()
  const [open, setOpen] = useState<Open>()
  const close = () => setOpen(undefined)
  const selected = overview.warehouses.find(
    ({ id }) => id === overview.selectedId,
  )

  const heading = (
    <PageHeading
      title="Repartos"
      description="Asigna producto a tus repartidores y, al final del día, liquida lo que vendieron y lo que sobró."
    />
  )
  if (!selected) {
    return (
      <>
        {heading}
        <p className="text-sm text-ink-muted">
          Aún no tienes almacenes asignados.
        </p>
      </>
    )
  }

  const onRoute = new Set(
    overview.assignments
      .filter(({ status }) => status === 'En ruta')
      .map(({ riderId }) => riderId),
  )
  const freeRiders = overview.riders.filter(
    (rider) => rider.active && !onRoute.has(rider.id),
  )
  const hasOpen = onRoute.size > 0
  const blockedReason = newAssignmentBlock({
    activeRiders: overview.riders.filter(({ active }) => active).length,
    freeRiders: freeRiders.length,
    products: overview.products.length,
  })

  const deliveries = (
    <>
      {!overview.cash && (
        <WarningInline className="mt-0 mb-5">
          {hasOpen
            ? 'La caja de este almacén está cerrada. Puedes asignar, pero para liquidar un reparto necesitas abrirla en Ventas.'
            : 'La caja de este almacén está cerrada. Para liquidar un reparto necesitarás abrirla en Ventas.'}
        </WarningInline>
      )}
      <UnsettledDeliveries warehouseId={selected.id} className="mb-5" />
      <LiveRoutesPanel
        warehouseId={selected.id}
        origin={overview.warehouseLocation}
      />
      <AssignmentsSection
        assignments={overview.assignments}
        canAssign={blockedReason === null}
        blockedReason={blockedReason}
        onNew={() => setOpen({ kind: 'assign' })}
        isOwner={overview.canManageRiders}
        onAction={(action, assignment) => {
          if (action === 'printNote') {
            return void printSettlementNote(
              assignment,
              selected.name,
              business.name,
            )
          }
          if (action === 'printLoad') {
            return void printLoadNote(assignment, selected.name, business.name)
          }
          if (action === 'prepareNext') {
            const block = prepareNextBlock(
              assignment.riderId,
              onRoute,
              overview.riders.some(
                (rider) => rider.id === assignment.riderId && rider.active,
              ),
            )
            if (block) return toast.error(block)
            if (!overview.products.length) {
              return toast.error(
                'No hay producto disponible en este almacén para repartir.',
              )
            }
            return setOpen({ kind: 'next', assignment })
          }
          setOpen({ kind: action, assignment })
        }}
      />
      {(overview.canManageRiders || overview.canGrantRiderAccess) && (
        <RidersCatalog
          riders={overview.riders}
          canEdit={overview.canManageRiders}
          onRouteIds={onRoute}
          onNew={() => setOpen({ kind: 'rider' })}
          onRename={(rider) => setOpen({ kind: 'rider', rider })}
          onAccess={(rider) => setOpen({ kind: 'access', rider })}
        />
      )}
      {open?.kind === 'view' && (
        <AssignmentProductsDialog
          key={open.assignment.id}
          assignment={open.assignment}
          warehouseLocation={overview.warehouseLocation}
          onClose={close}
        />
      )}
      {open?.kind === 'assign' && (
        <AssignDialog
          riders={freeRiders}
          routes={overview.routes}
          products={overview.products}
          leftovers={overview.leftovers}
          onClose={close}
        />
      )}
      {open?.kind === 'recharge' && (
        <AssignDialog
          key={open.assignment.id}
          riders={[]}
          products={overview.products}
          recharge={open.assignment}
          onClose={close}
        />
      )}
      {open?.kind === 'edit' && (
        <EditLoadDialog
          key={open.assignment.id}
          assignment={open.assignment}
          products={overview.products}
          onClose={close}
        />
      )}
      {open?.kind === 'next' && (
        <NextAssignmentDialog
          assignment={open.assignment}
          riders={freeRiders}
          routes={overview.routes}
          products={overview.products}
          onClose={close}
        />
      )}
      {open?.kind === 'rider' && (
        <RiderDialog
          key={open.rider?.id ?? 'new'}
          warehouseId={selected.id}
          rider={open.rider}
          onClose={close}
        />
      )}
      {open?.kind === 'access' && (
        <RiderAccessDialog
          key={open.rider.id}
          rider={open.rider}
          onClose={close}
        />
      )}
      {open?.kind === 'settle' && (
        <SettleDialog
          key={open.assignment.id}
          assignment={open.assignment}
          warehouseName={selected.name}
          cashOpen={overview.cash !== null}
          onClose={close}
        />
      )}
      {open?.kind === 'editSettlement' && (
        <SettleDialog
          key={open.assignment.id}
          assignment={open.assignment}
          editing
          warehouseName={selected.name}
          cashOpen={overview.cash !== null}
          onClose={close}
        />
      )}
      {open?.kind === 'cancel' && (
        <CancelAssignmentDialog assignment={open.assignment} onClose={close} />
      )}
    </>
  )

  return (
    <>
      {heading}
      <Tabs
        value={view}
        onValueChange={(next) => {
          if (next === 'repartos' || next === 'rutas') onViewChange?.(next)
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
        <TabsContent value="repartos">{deliveries}</TabsContent>
        <TabsContent value="rutas">
          <RoutesSection
            warehouseId={selected.id}
            routeId={routeId}
            onRouteChange={(id) => onRouteChange?.(id)}
          />
        </TabsContent>
      </Tabs>
    </>
  )
}
