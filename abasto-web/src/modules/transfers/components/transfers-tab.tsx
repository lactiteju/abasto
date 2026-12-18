import { useState } from 'react'
import { toast } from 'sonner'

import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  FileDownIcon,
  PackageCheckIcon,
  PlusIcon,
  EyeIcon,
  TruckIcon,
  XIcon,
} from 'lucide-react'

import { RowActionsMenu } from '#/components/row-actions-menu'
import type { RowMenuItem } from '#/components/row-actions-menu'
import {
  ActionButton,
  IconButton,
} from '#/modules/inventory/components/action-button'
import { EmptyPanel } from '#/modules/inventory/components/empty-panel'
import {
  ListBody,
  ListCell,
  ListHead,
  ListPanel,
  ListRow,
  ListTable,
} from '#/modules/inventory/components/list-panel'
import { SectionRow } from '#/modules/inventory/components/section-row'
import { StockBadge } from '#/modules/inventory/components/stock-badge'
import { dateLabel, timeLabel } from '#/modules/inventory/lib/format'
import { TransferLoadDialog } from '#/modules/transfers/components/transfer-load-dialog'
import { transferActions } from '#/modules/transfers/lib/transfer-drafts'
import {
  loadSummary,
  shortageLabel,
  transferStatusLabel,
} from '#/modules/transfers/lib/transfer-labels'
import type { TransferListItem } from '#/modules/transfers/services/transfer-reads'

type TransfersTabProps = {
  transfers: ReadonlyArray<TransferListItem>
  /** Ids of the warehouses the actor manages. */
  manages: ReadonlySet<string>
  /** The selected warehouse can send (the actor manages it and there are destinations). */
  canSend: boolean
  onNew: () => void
  onReceive: (transfer: TransferListItem) => void
  onCancel: (transfer: TransferListItem) => void
}

/** Transfers leaving or arriving at the selected warehouse. */
export function TransfersTab({
  transfers,
  manages,
  canSend,
  onNew,
  onReceive,
  onCancel,
}: TransfersTabProps) {
  const [viewingId, setViewingId] = useState<string | null>(null)
  const viewing = transfers.find((transfer) => transfer.id === viewingId)
  return (
    <>
      <SectionRow
        title="Traslados entre almacenes"
        description="Lo que sale hacia otro almacén y lo que está en camino. El destino confirma lo que llegó y lo que no llegó regresa al origen."
        action={
          canSend ? (
            <ActionButton tone="primary" onClick={onNew}>
              <PlusIcon size={19} />
              Nuevo traslado
            </ActionButton>
          ) : undefined
        }
      />
      {transfers.length ? (
        <ListPanel>
          <ListTable>
            <ListHead>{['Traslado', 'Carga', 'Estado', 'Fecha', '']}</ListHead>
            <ListBody>
              {transfers.map((transfer) => (
                <TransferRow
                  key={transfer.id}
                  transfer={transfer}
                  manages={manages}
                  onReceive={onReceive}
                  onCancel={onCancel}
                  onView={(item) => setViewingId(item.id)}
                />
              ))}
            </ListBody>
          </ListTable>
        </ListPanel>
      ) : (
        <EmptyPanel
          icon={TruckIcon}
          title="Aún no hay traslados"
          description={
            canSend
              ? 'Envía mercancía a otro almacén y aparecerá aquí.'
              : 'Los traslados de este almacén aparecerán aquí.'
          }
        />
      )}
      {viewing && (
        <TransferLoadDialog
          transfer={viewing}
          canReceive={transferActions(viewing, manages).canReceive}
          onReceive={(item) => {
            setViewingId(null)
            onReceive(item)
          }}
          onClose={() => setViewingId(null)}
        />
      )}
    </>
  )
}

async function exportPdf(transfer: TransferListItem) {
  try {
    const { downloadTransfer } =
      await import('#/modules/transfers/lib/transfer-pdf')
    await downloadTransfer(transfer)
  } catch (failure) {
    console.error('Traslado PDF', failure)
    toast.error('No se pudo generar el PDF del traslado.')
  }
}

function TransferRow({
  transfer,
  manages,
  onReceive,
  onCancel,
  onView,
}: {
  transfer: TransferListItem
  manages: ReadonlySet<string>
  onReceive: (transfer: TransferListItem) => void
  onCancel: (transfer: TransferListItem) => void
  onView: (transfer: TransferListItem) => void
}) {
  const outgoing = transfer.direction === 'out'
  const Icon = outgoing ? ArrowUpRightIcon : ArrowDownLeftIcon
  const { canReceive, canCancel } = transferActions(transfer, manages)
  const created = new Date(transfer.createdAt).toISOString()
  const items: Array<RowMenuItem> = [
    ...(canReceive
      ? [
          {
            key: 'receive',
            label: 'Confirmar recepción',
            icon: <PackageCheckIcon size={17} />,
            onSelect: () => onReceive(transfer),
          },
        ]
      : []),
    {
      key: 'pdf',
      label: 'Exportar PDF',
      icon: <FileDownIcon size={17} />,
      onSelect: () => void exportPdf(transfer),
    },
    ...(canCancel
      ? [
          {
            key: 'cancel',
            label: 'Cancelar',
            icon: <XIcon size={17} />,
            destructive: true,
            onSelect: () => onCancel(transfer),
          },
        ]
      : []),
  ]
  return (
    <ListRow className="cursor-pointer" onClick={() => onView(transfer)}>
      <ListCell>
        <span className="flex items-center gap-[11px]">
          <span
            className={
              outgoing
                ? 'flex size-[34px] shrink-0 items-center justify-center rounded-[9px] bg-[#fbf0eb] text-[#c08169]'
                : 'flex size-[34px] shrink-0 items-center justify-center rounded-[9px] bg-[#edf7f2] text-[#408d76]'
            }
          >
            <Icon size={18} />
          </span>
          <span>
            <strong className="text-[#5f4a51]">
              {outgoing
                ? `Hacia ${transfer.toWarehouseName}`
                : `Desde ${transfer.fromWarehouseName}`}
            </strong>
            <small className="block text-[#907e84]">
              {outgoing
                ? `Desde ${transfer.fromWarehouseName}`
                : `Hacia ${transfer.toWarehouseName}`}
              {' · '}Enviado por {transfer.createdByName}
            </small>
          </span>
        </span>
      </ListCell>
      <ListCell>
        {loadSummary(transfer)}
        {transfer.notes && (
          <small className="block text-[#907e84]">{transfer.notes}</small>
        )}
      </ListCell>
      <ListCell>
        <StockBadge value={transferStatusLabel(transfer.status)} />
        {transfer.shortage > 0 && (
          <small className="block text-[#a08442]">
            {shortageLabel(transfer)}
          </small>
        )}
      </ListCell>
      <ListCell>
        {dateLabel(created)}
        <small className="block text-[#907e84]">{timeLabel(created)}</small>
      </ListCell>
      <ListCell>
        <span
          className="flex flex-wrap items-center justify-end gap-2"
          onClick={(event) => event.stopPropagation()}
        >
          <IconButton aria-label="Ver carga" onClick={() => onView(transfer)}>
            <EyeIcon size={18} />
          </IconButton>
          <RowActionsMenu
            label={`Acciones del traslado ${outgoing ? 'hacia' : 'desde'} ${outgoing ? transfer.toWarehouseName : transfer.fromWarehouseName}`}
            items={items}
          />
        </span>
      </ListCell>
    </ListRow>
  )
}
