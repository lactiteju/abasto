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
  onConfirm: () => void
  onClose: () => void
}

/** Asks before a sale takes units past their expiry day. */
export function ExpiredSaleDialog({
  items,
  onConfirm,
  onClose,
}: ExpiredSaleDialogProps) {
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Vender producto vencido?</AlertDialogTitle>
          <AlertDialogDescription>
            Lo vigente no alcanza. Esta venta incluye producto con la caducidad
            pasada:
          </AlertDialogDescription>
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
          <AlertDialogAction onClick={onConfirm}>
            Vender vencido
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
