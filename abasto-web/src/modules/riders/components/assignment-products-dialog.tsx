import { RouteMapPreview } from '#/modules/routes/components/route-map-preview'
import { useRouteDetail } from '#/modules/routes/hooks/use-routes-overview'
import { StatusBadge } from '#/components/status-badge'
import { ActionButton } from '#/modules/inventory/components/action-button'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'
import { formatKm, formatMinutes } from '#/modules/routes/lib/route-format'
import { formatCents } from '#/modules/pricing/lib/money'
import { DifferenceText } from '#/modules/riders/components/difference-text'
import { loadSummary, statusTone } from '#/modules/riders/lib/assignment-view'
import { describeQuantity } from '#/modules/riders/lib/box-quantities'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'
import { routeLabel } from '#/modules/riders/lib/route-label'

type AssignmentProductsDialogProps = {
  assignment: AssignmentDetail
  /** Warehouse coordinates; without them the route map is not shown. */
  warehouseLocation?: { latitude: number; longitude: number } | null
  onClose: () => void
}

/** Read-only map of the route this load follows (only when it has a path). */
function AssignmentRouteMap({
  assignment,
  origin,
}: {
  assignment: AssignmentDetail
  origin: { latitude: number; longitude: number }
}) {
  const query = useRouteDetail(assignment.warehouseId, assignment.routeId!)
  const route = query.data
  if (!route?.geometry) return null
  return (
    <div className="mt-5">
      <h3 className="mb-2 text-sm font-[650] text-[#5f4a51]">
        {routeLabel(assignment.routeName ?? '')}
        {assignment.routeDistanceKm !== null &&
          assignment.routeDurationMin !== null &&
          ` · ${formatKm(assignment.routeDistanceKm)} · ${formatMinutes(assignment.routeDurationMin)}`}
      </h3>
      <RouteMapPreview
        origin={origin}
        points={route.points}
        geometry={route.geometry}
        className="h-[280px]"
      />
    </div>
  )
}

const th =
  'px-3 py-2.5 text-left text-xs font-semibold text-[#8a767c] first:pl-0 last:pr-0'
const td = 'px-3 py-3 align-top text-sm text-[#5f4a51] first:pl-0 last:pr-0'

/** Everything an assignment carried and, once settled, what came of it. */
export function AssignmentProductsDialog({
  assignment,
  warehouseLocation = null,
  onClose,
}: AssignmentProductsDialogProps) {
  const settled = assignment.status === 'Liquidada'
  const summary = loadSummary(assignment.lines)
  const hasScrap = assignment.lines.some((l) => (l.scrapQuantity ?? 0) > 0)
  return (
    <InventoryDialog
      title={`Productos de ${assignment.riderName}`}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={statusTone(assignment.status)}>
            {assignment.status}
          </StatusBadge>
          {summary.detail}
        </span>
      }
      size={settled ? 'count' : 'standard'}
      onClose={onClose}
      footer={
        <DialogActions>
          <ActionButton type="button" onClick={onClose}>
            Cerrar
          </ActionButton>
        </DialogActions>
      }
    >
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-[#efe8e0]">
            <th className={th}>Producto</th>
            <th className={th}>Asignado</th>
            {settled && (
              <>
                <th className={th}>Vendió</th>
                <th className={th}>Regresó</th>
                {hasScrap && <th className={th}>Merma</th>}
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {assignment.lines.map((line) => (
            <tr key={line.id} className="border-b border-[#f4efe9]">
              <td className={td}>
                <strong className="font-[650]">{line.productName}</strong>
              </td>
              <td className={td}>
                {describeQuantity(line.assignedQuantity, line.boxFactor)}
              </td>
              {settled && (
                <>
                  <td className={td}>
                    {describeQuantity(line.soldQuantity ?? 0, line.boxFactor)}
                  </td>
                  <td className={td}>
                    {describeQuantity(
                      line.leftoverQuantity ?? 0,
                      line.boxFactor,
                    )}
                  </td>
                  {hasScrap && (
                    <td className={td}>
                      {(line.scrapQuantity ?? 0) > 0
                        ? describeQuantity(
                            line.scrapQuantity ?? 0,
                            line.boxFactor,
                          )
                        : '—'}
                    </td>
                  )}
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {assignment.sales.length > 0 && (
        <section className="mt-5" data-testid="assignment-sales">
          <h3 className="mb-2 text-sm font-[650] text-[#5f4a51]">
            Ventas del repartidor ·{' '}
            {formatCents(
              assignment.sales.reduce((sum, sale) => sum + sale.totalCents, 0),
            )}
          </h3>
          <ul className="grid gap-2">
            {assignment.sales.map((sale) => (
              <li
                key={sale.id}
                className="rounded-[10px] border border-[#efe9e3] px-4 py-3 text-sm text-[#5f4a51]"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <strong className="font-[650]">{sale.customerName}</strong>
                  <span>
                    {new Intl.DateTimeFormat('es-MX', {
                      hour: '2-digit',
                      minute: '2-digit',
                    }).format(sale.soldAt)}{' '}
                    · {formatCents(sale.totalCents)}
                  </span>
                </div>
                <small className="text-[#907e84]">
                  {sale.lines
                    .map(
                      (line) =>
                        `${line.quantity} ${line.presentationName} ${line.productName}`,
                    )
                    .join(' · ')}{' '}
                  · recibió {formatCents(sale.cashReceivedCents)}
                  {sale.changeCents > 0
                    ? ` · cambio ${formatCents(sale.changeCents)}`
                    : ''}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}
      {assignment.routeId && warehouseLocation && (
        <AssignmentRouteMap
          assignment={assignment}
          origin={warehouseLocation}
        />
      )}
      {settled && assignment.expectedCents !== null && (
        <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 rounded-[10px] bg-[#faf6f1] px-4 py-3 text-sm text-[#5f4a51]">
          <dt>Esperado</dt>
          <dd className="text-right">
            {formatCents(assignment.expectedCents)}
          </dd>
          <dt>Entregó</dt>
          <dd className="text-right">
            {formatCents(assignment.deliveredCents ?? 0)}
          </dd>
          <dt className="font-semibold">Diferencia</dt>
          <dd className="text-right">
            <DifferenceText cents={assignment.differenceCents ?? 0} />
          </dd>
        </dl>
      )}
    </InventoryDialog>
  )
}
