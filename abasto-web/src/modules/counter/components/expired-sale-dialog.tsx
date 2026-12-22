import { useRef } from 'react'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog'
import type { ExpiredUse } from '#/modules/counter/lib/expired-stock'
import { countLabel } from '#/modules/counter/lib/sellable'

type ExpiredSaleDialogProps = {
  items: ReadonlyArray<ExpiredUse>
  title?: string
  description?: string
  confirmLabel?: string
  onConfirm: () => void
  onClose: () => void
}

/** Asks before a sale (or an order edit or delivery) takes units past their expiry day. */
export function ExpiredSaleDialog({
  items,
  title = '¿Vender producto vencido?',
  description = 'Lo vigente no alcanza. Esta venta incluye producto con la caducidad pasada:',
  confirmLabel = 'Vender vencido',
  onConfirm,
  onClose,
}: ExpiredSaleDialogProps) {
  // Confirming closes the dialog too: only a close without it is a «Volver».
  const confirmed = useRef(false)
  return (
    <AlertDialog
      open
      onOpenChange={(open) => !open && !confirmed.current && onClose()}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="list-disc pl-5 text-sm">
          {items.map((item) => (
            <li key={item.productId}>
              {item.productName}: {countLabel(item.quantity, item.unit)}
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Volver</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              confirmed.current = true
              onConfirm()
            }}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
