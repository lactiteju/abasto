import type { ReactNode } from 'react'

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog'
import { ActionButton } from '#/modules/counter/components/action-button'
import { cn } from '#/lib/utils/cn'

type OrderConfirmDialogProps = {
  title: string
  children: ReactNode
  confirmLabel: string
  destructive?: boolean
  pending: boolean
  onConfirm: () => Promise<unknown>
  onClose: () => void
}

/** Confirmation of a row action that moves cash or stock. */
export function OrderConfirmDialog({
  title,
  children,
  confirmLabel,
  destructive = false,
  pending,
  onConfirm,
  onClose,
}: OrderConfirmDialogProps) {
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent maximizable={false}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{children}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-auto min-h-11 px-4">
            No, volver
          </AlertDialogCancel>
          <ActionButton
            tone="primary"
            disabled={pending}
            className={cn(
              destructive && 'bg-destructive hover:bg-destructive/90',
            )}
            onClick={() => void onConfirm().then(onClose)}
          >
            {confirmLabel}
          </ActionButton>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
