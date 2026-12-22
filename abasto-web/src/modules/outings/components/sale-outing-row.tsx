import { StatusBadge } from '#/components/status-badge'
import { dateLabel, timeLabel } from '#/modules/inventory/lib/format'
import { ListCell, ListRow } from '#/modules/inventory/components/list-panel'
import { OutingSelect } from '#/modules/outings/components/outing-select'
import { outingKindLabel } from '#/modules/outings/lib/outing-view'
import { AssignmentActionsMenu } from '#/modules/riders/components/assignment-actions-menu'
import { DifferenceText } from '#/modules/riders/components/difference-text'
import {
  loadSummary,
  statusTone,
  whenLabel,
} from '#/modules/riders/lib/assignment-view'
import type { RowAction } from '#/modules/riders/lib/next-assignment'
import { routeLabel } from '#/modules/riders/lib/route-label'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'

type Props = {
  assignment: AssignmentDetail
  today: string
  /** «2 de 5» of the recorrido; null without one. */
  progress: string | null
  isOwner: boolean
  selected: boolean
  onSelect?: () => void
  onAction: (action: RowAction, assignment: AssignmentDetail) => void
}

export function SaleOutingRow({
  assignment,
  today,
  progress,
  isOwner,
  selected,
  onSelect,
  onAction,
}: Props) {
  const settled = assignment.status === 'Liquidada'
  const when = new Date(
    assignment.closedAt ?? assignment.createdAt,
  ).toISOString()
  const happened = whenLabel(assignment.status, when, today)
  const summary = loadSummary(assignment.lines)
  return (
    <ListRow>
      <ListCell>
        <OutingSelect
          riderName={assignment.riderName}
          selected={selected}
          onSelect={onSelect}
        />
        <small className="block text-[#907e84]">
          {outingKindLabel.venta}
          {assignment.routeName && ` · ${routeLabel(assignment.routeName)}`}
        </small>
      </ListCell>
      <ListCell>
        <button
          type="button"
          className="group block max-w-[340px] rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label={`Ver productos de ${assignment.riderName}`}
          onClick={() => onAction('view', assignment)}
        >
          <span className="flex items-baseline gap-1.5">
            <strong className="truncate group-hover:underline">
              {summary.lead}
            </strong>
            {summary.extra > 0 && (
              <span className="shrink-0 text-[#7a5f69] group-hover:underline">
                +{summary.extra} más
              </span>
            )}
          </span>
          <small className="block text-[#907e84]">{summary.detail}</small>
        </button>
      </ListCell>
      <ListCell>{progress ?? '—'}</ListCell>
      <ListCell>
        <StatusBadge tone={statusTone(assignment.status)}>
          {assignment.status}
        </StatusBadge>
        {settled && assignment.differenceCents !== null && (
          <small className="mt-1 block">
            <DifferenceText cents={assignment.differenceCents} />
          </small>
        )}
      </ListCell>
      <ListCell>
        {happened.verb} {happened.today ? 'hoy' : dateLabel(when)}
        <small className="block text-[#907e84]">{timeLabel(when)}</small>
      </ListCell>
      <ListCell>
        <span className="flex justify-end">
          <AssignmentActionsMenu
            assignment={assignment}
            isOwner={isOwner}
            onAction={onAction}
          />
        </span>
      </ListCell>
    </ListRow>
  )
}
