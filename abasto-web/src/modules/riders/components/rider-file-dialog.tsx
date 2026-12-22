import { StatusBadge } from '#/components/status-badge'
import { ActionButton } from '#/modules/inventory/components/action-button'
import { FormError } from '#/modules/inventory/components/info-blocks'
import { InventoryDialog } from '#/modules/inventory/components/inventory-dialog'
import {
  ListBody,
  ListCell,
  ListHead,
  ListPanel,
  ListRow,
  ListTable,
} from '#/modules/inventory/components/list-panel'
import { formatCents } from '#/modules/pricing/lib/money'
import { useRiderFile } from '#/modules/riders/hooks/use-rider-file'
import {
  differenceLabel,
  statusTone,
} from '#/modules/riders/lib/assignment-view'
import { runStatus } from '#/modules/riders/lib/rider-directory-view'
import type { RiderOuting } from '#/modules/riders/lib/rider-directory-view'

const dayLabel = (date: string) =>
  new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`))

function OutingRow({ outing, today }: { outing: RiderOuting; today: string }) {
  const status =
    outing.kind === 'sale'
      ? { label: outing.status, tone: statusTone(outing.status) }
      : runStatus(outing, today)
  return (
    <ListRow>
      <ListCell>{dayLabel(outing.date)}</ListCell>
      <ListCell>
        {outing.kind === 'sale' ? 'Venta en ruta' : 'Entrega de pedidos'}
        {outing.kind === 'sale' && outing.routeName && (
          <small className="block">{outing.routeName}</small>
        )}
      </ListCell>
      <ListCell>
        <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
      </ListCell>
      <ListCell>
        {outing.kind === 'sale' ? (
          outing.differenceCents === null ? (
            '—'
          ) : (
            differenceLabel(outing.differenceCents)
          )
        ) : (
          <>
            Entregados {outing.summary.delivered} · Fallidos{' '}
            {outing.summary.failed} · Pendientes {outing.summary.pending}
            <small className="block">
              Efectivo reportado {formatCents(outing.summary.reportedCents)} de{' '}
              {formatCents(outing.summary.expectedCents)} esperado
            </small>
          </>
        )}
      </ListCell>
    </ListRow>
  )
}

/** A rider's recent outings of both kinds. */
export function RiderFileDialog({
  rider,
  onClose,
}: {
  rider: { id: string; name: string }
  onClose: () => void
}) {
  const file = useRiderFile(rider.id)
  return (
    <InventoryDialog
      title={rider.name}
      description="Sus salidas más recientes, de venta en ruta y de entrega de pedidos."
      size="count"
      onClose={onClose}
    >
      {file.isPending ? (
        <p className="text-sm text-[#907e84]">Cargando salidas…</p>
      ) : file.isError ? (
        <>
          <FormError>{file.error.message}</FormError>
          <span className="flex">
            <ActionButton onClick={() => void file.refetch()}>
              Reintentar
            </ActionButton>
          </span>
        </>
      ) : file.data.outings.length ? (
        <ListPanel>
          <ListTable>
            <ListHead>{['Fecha', 'Tipo', 'Estado', 'Detalle']}</ListHead>
            <ListBody>
              {file.data.outings.map((outing) => (
                <OutingRow
                  key={outing.id}
                  outing={outing}
                  today={file.data.today}
                />
              ))}
            </ListBody>
          </ListTable>
        </ListPanel>
      ) : (
        <p className="text-sm text-[#907e84]">Todavía no tiene salidas.</p>
      )}
    </InventoryDialog>
  )
}
