import { ActionButton } from '#/modules/inventory/components/action-button'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'
import { useInventoryActions } from '#/modules/inventory/hooks/use-inventory-actions'

type LossClearDialogProps = {
  warehouseId: string
  /** Mermas currently listed, for the confirmation text. */
  count: number
  onClose: () => void
}

/** Owner «Limpiar mermas»: confirms hiding every listed merma; stock does not change. */
export function LossClearDialog({
  warehouseId,
  count,
  onClose,
}: LossClearDialogProps) {
  const actions = useInventoryActions()

  async function confirm() {
    const result = await actions.clearLosses(warehouseId)
    if (result) onClose()
  }

  return (
    <InventoryDialog
      title="Limpiar mermas"
      description={`Se ocultarán ${count} ${count === 1 ? 'merma' : 'mermas'} de la lista. Las piezas no regresan al inventario y los reportes siguen contándolas.`}
      onClose={onClose}
    >
      <DialogActions>
        <ActionButton type="button" onClick={onClose}>
          Cancelar
        </ActionButton>
        <ActionButton
          tone="primary"
          type="button"
          disabled={actions.pending}
          onClick={() => void confirm()}
        >
          {actions.pending ? 'Limpiando…' : 'Limpiar mermas'}
        </ActionButton>
      </DialogActions>
    </InventoryDialog>
  )
}
