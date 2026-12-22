import { RowActionsMenu } from '#/components/row-actions-menu'
import { StatusBadge } from '#/components/status-badge'
import {
  progressLabel,
  formatPlanDate,
} from '#/modules/deliveries/lib/plan-view'
import { runSummary } from '#/modules/deliveries/lib/stop-marks'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { ListCell, ListRow } from '#/modules/inventory/components/list-panel'
import { OutingSelect } from '#/modules/outings/components/outing-select'
import {
  deliveryStatus,
  outingKindLabel,
} from '#/modules/outings/lib/outing-view'
import type { DeliveryOuting } from '#/modules/outings/services/delivery-outings'
import { formatCents } from '#/modules/pricing/lib/money'

type Props = {
  run: DeliveryOuting
  today: string
  selected: boolean
  onSelect?: () => void
  settling: boolean
  onSettle: (riderId: string) => void
  onViewOrders: (date: string) => void
}

export function DeliveryOutingRow({
  run,
  today,
  selected,
  onSelect,
  settling,
  onSettle,
  onViewOrders,
}: Props) {
  const summary = runSummary(run.stops)
  const status = deliveryStatus(run, today)
  return (
    <ListRow>
      <ListCell>
        <OutingSelect
          riderName={run.riderName}
          selected={selected}
          onSelect={onSelect}
        />
        <small className="block text-[#907e84]">
          {outingKindLabel.entrega}
        </small>
      </ListCell>
      <ListCell>
        <strong>
          {run.stops.length} {run.stops.length === 1 ? 'pedido' : 'pedidos'}
        </strong>
        <small className="block text-[#907e84]">
          Efectivo reportado {formatCents(summary.reportedCents)} de{' '}
          {formatCents(summary.expectedCents)}
        </small>
      </ListCell>
      <ListCell>{progressLabel(run)}</ListCell>
      <ListCell>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </ListCell>
      <ListCell>
        {run.date === today ? 'Hoy' : formatPlanDate(run.date)}
      </ListCell>
      <ListCell>
        <span className="flex flex-wrap items-center justify-end gap-2">
          {summary.unsettled > 0 && (
            <ActionButton
              className="min-h-9 px-3"
              disabled={settling}
              onClick={() => onSettle(run.riderId)}
            >
              Liquidar entregas
            </ActionButton>
          )}
          <RowActionsMenu
            label={`Acciones de entrega de ${run.riderName}`}
            items={[
              {
                key: 'orders',
                label: 'Ver pedidos',
                onSelect: () => onViewOrders(run.date),
              },
            ]}
          />
        </span>
      </ListCell>
    </ListRow>
  )
}
