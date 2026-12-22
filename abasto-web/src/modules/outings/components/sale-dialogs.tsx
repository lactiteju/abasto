import type { SaleDialog } from '#/modules/outings/hooks/use-sale-actions'
import { AssignmentProductsDialog } from '#/modules/riders/components/assignment-products-dialog'
import { AssignDialog } from '#/modules/riders/forms/assign-dialog'
import { CancelAssignmentDialog } from '#/modules/riders/forms/cancel-assignment-dialog'
import { EditLoadDialog } from '#/modules/riders/forms/edit-load-dialog'
import { SettleDialog } from '#/modules/riders/forms/settle-dialog'
import {
  prefillFromSettlement,
  prefillNotices,
} from '#/modules/riders/lib/next-assignment'
import type { RidersOverview } from '#/modules/riders/lib/riders-view'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'
import type { Rider } from '#/modules/riders/services/riders'

type Props = {
  open: SaleDialog | undefined
  overview: RidersOverview
  warehouseName: string
  freeRiders: ReadonlyArray<Rider>
  onClose: () => void
}

export function SaleDialogs({
  open,
  overview,
  warehouseName,
  freeRiders,
  onClose,
}: Props) {
  if (!open) return null
  if (open.kind === 'assign') {
    return (
      <AssignDialog
        riders={freeRiders}
        routes={overview.routes}
        products={overview.products}
        leftovers={overview.leftovers}
        onClose={onClose}
      />
    )
  }
  const { assignment } = open
  switch (open.kind) {
    case 'view':
      return (
        <AssignmentProductsDialog
          key={assignment.id}
          assignment={assignment}
          warehouseLocation={overview.warehouseLocation}
          onClose={onClose}
        />
      )
    case 'recharge':
      return (
        <AssignDialog
          key={assignment.id}
          riders={[]}
          products={overview.products}
          recharge={assignment}
          onClose={onClose}
        />
      )
    case 'edit':
      return (
        <EditLoadDialog
          key={assignment.id}
          assignment={assignment}
          products={overview.products}
          onClose={onClose}
        />
      )
    case 'next':
      return (
        <NextAssignmentDialog
          assignment={assignment}
          riders={freeRiders}
          overview={overview}
          onClose={onClose}
        />
      )
    case 'settle':
    case 'editSettlement':
      return (
        <SettleDialog
          key={assignment.id}
          assignment={assignment}
          editing={open.kind === 'editSettlement'}
          warehouseName={warehouseName}
          cashOpen={overview.cash !== null}
          onClose={onClose}
        />
      )
    case 'cancel':
      return (
        <CancelAssignmentDialog assignment={assignment} onClose={onClose} />
      )
  }
}

/** Next outing of the same rider, prefilled with what came back. */
function NextAssignmentDialog({
  assignment,
  riders,
  overview,
  onClose,
}: {
  assignment: AssignmentDetail
  riders: ReadonlyArray<Rider>
  overview: RidersOverview
  onClose: () => void
}) {
  const prefill = prefillFromSettlement(assignment.lines, overview.products)
  return (
    <AssignDialog
      key={assignment.id}
      riders={riders}
      routes={overview.routes}
      initialRouteId={assignment.routeId}
      products={overview.products}
      initialRiderId={assignment.riderId}
      initialLines={prefill.lines}
      notices={prefillNotices(prefill)}
      onClose={onClose}
    />
  )
}
