import { PackageCheckIcon, PrinterIcon } from 'lucide-react'

import { toast } from 'sonner'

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

async function print(transfer: TransferListItem) {
  try {
    const { printTransfer } =
      await import('#/modules/transfers/lib/transfer-pdf')
    await printTransfer(transfer)
  } catch (failure) {
    console.error('Imprimir traslado', failure)
    toast.error('No se pudo preparar la impresión del traslado.')
  }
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
          <span className="flex flex-wrap items-center gap-2">
            <ActionButton onClick={() => void print(transfer)}>
              <PrinterIcon size={17} />
              Imprimir
            </ActionButton>
            {canReceive && (
              <ActionButton tone="primary" onClick={() => onReceive(transfer)}>
                <PackageCheckIcon size={17} />
                Confirmar recepción
              </ActionButton>
            )}
          </span>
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
