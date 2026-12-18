import { PackageCheckIcon } from 'lucide-react'

import { ActionButton } from '#/modules/inventory/components/action-button'
import { StockBadge } from '#/modules/inventory/components/stock-badge'
import { InventoryDialog } from '#/modules/inventory/components/inventory-dialog'
import { dateLabel } from '#/modules/inventory/lib/format'
import { TransferLoadTable } from '#/modules/transfers/components/transfer-load-table'
import {
  loadSummary,
  shortageLabel,
  transferStatusLabel,
} from '#/modules/transfers/lib/transfer-labels'
import type { TransferListItem } from '#/modules/transfers/services/transfer-reads'

type TransferLoadDialogProps = {
  transfer: TransferListItem
  canReceive: boolean
  onReceive: (transfer: TransferListItem) => void
  onClose: () => void
}

/** «Carga del traslado»: route, status, date and every line sent. */
export function TransferLoadDialog({
  transfer,
  canReceive,
  onReceive,
  onClose,
}: TransferLoadDialogProps) {
  const created = new Date(transfer.createdAt).toISOString()
  return (
    <InventoryDialog
      title="Carga del traslado"
      eyebrow={`${transfer.fromWarehouseName} → ${transfer.toWarehouseName}`.toUpperCase()}
      description={
        <span className="flex flex-wrap items-center gap-2">
          <StockBadge value={transferStatusLabel(transfer.status)} />
          <span>{dateLabel(created)}</span>
          {transfer.shortage > 0 && <span>· {shortageLabel(transfer)}</span>}
        </span>
      }
      size="count"
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <strong className="text-[#5f4a51]">{loadSummary(transfer)}</strong>
          {canReceive && (
            <ActionButton tone="primary" onClick={() => onReceive(transfer)}>
              <PackageCheckIcon size={17} />
              Confirmar recepción
            </ActionButton>
          )}
        </div>
      }
    >
      {transfer.notes && (
        <p className="text-sm text-[#907e84]">{transfer.notes}</p>
      )}
      <TransferLoadTable transfer={transfer} />
    </InventoryDialog>
  )
}
