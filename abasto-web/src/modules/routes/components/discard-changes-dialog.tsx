import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog'
import { ActionButton } from '#/modules/inventory/components/action-button'

type Props = {
  /** What happens on confirm, e.g. «Cambiar sin guardar». */
  confirmLabel: string
  onConfirm: () => void
  onClose: () => void
}

/** Asks before dropping the unsaved points of a recorrido. */
export function DiscardChangesDialog({
  confirmLabel,
  onConfirm,
  onClose,
}: Props) {
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent maximizable={false}>
        <AlertDialogHeader>
          <AlertDialogTitle>Tienes cambios sin guardar</AlertDialogTitle>
          <AlertDialogDescription>
            Si sigues, se pierden los puntos que moviste, agregaste o quitaste
            en este recorrido.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-auto min-h-11 px-4">
            Seguir editando
          </AlertDialogCancel>
          <ActionButton
            tone="primary"
            className="bg-destructive hover:bg-destructive/90"
            onClick={() => {
              onClose()
              onConfirm()
            }}
          >
            {confirmLabel}
          </ActionButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
