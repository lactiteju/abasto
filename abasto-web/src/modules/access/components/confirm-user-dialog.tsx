import { ActionButton } from '#/modules/inventory/components/action-button'
import {
  DialogActions,
  InventoryDialog,
} from '#/modules/inventory/components/inventory-dialog'

type ConfirmUserDialogProps = {
  title: string
  description: string
  confirmLabel: string
  keepLabel: string
  pending: boolean
  onConfirm: () => void
  onClose: () => void
}

/** Confirms a deactivate or delete; closing keeps the account as it is. */
export function ConfirmUserDialog({
  title,
  description,
  confirmLabel,
  keepLabel,
  pending,
  onConfirm,
  onClose,
}: ConfirmUserDialogProps) {
  return (
    <InventoryDialog title={title} description={description} onClose={onClose}>
      <DialogActions>
        <ActionButton type="button" onClick={onClose}>
          {keepLabel}
        </ActionButton>
        <ActionButton
          tone="primary"
          type="button"
          disabled={pending}
          onClick={onConfirm}
        >
          {confirmLabel}
        </ActionButton>
      </DialogActions>
    </InventoryDialog>
  )
}
