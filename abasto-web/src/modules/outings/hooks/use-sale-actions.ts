import { useState } from 'react'
import { toast } from 'sonner'

import { useBusiness } from '#/modules/business/hooks/use-business'
import { printLoadNote } from '#/modules/riders/hooks/use-load-note'
import { printSettlementNote } from '#/modules/riders/hooks/use-settlement-note'
import { prepareNextBlock } from '#/modules/riders/lib/next-assignment'
import type { RowAction } from '#/modules/riders/lib/next-assignment'
import type { RidersOverview } from '#/modules/riders/lib/riders-view'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'

export type SaleDialog =
  | { kind: 'assign' }
  | {
      kind: Exclude<RowAction, 'printNote' | 'printLoad' | 'prepareNext'>
      assignment: AssignmentDetail
    }
  | { kind: 'next'; assignment: AssignmentDetail }

/** Row actions of the sale outings: prints right away or opens a dialog. */
export function useSaleActions(
  overview: RidersOverview,
  warehouseName: string,
  onRoute: ReadonlySet<string>,
) {
  const business = useBusiness()
  const [open, setOpen] = useState<SaleDialog>()

  function onAction(action: RowAction, assignment: AssignmentDetail) {
    if (action === 'printNote') {
      return void printSettlementNote(assignment, warehouseName, business.name)
    }
    if (action === 'printLoad') {
      return void printLoadNote(assignment, warehouseName, business.name)
    }
    if (action === 'prepareNext') {
      const block = prepareNextBlock(
        assignment.riderId,
        onRoute,
        overview.riders.some(
          (rider) => rider.id === assignment.riderId && rider.active,
        ),
      )
      if (block) return void toast.error(block)
      if (!overview.products.length) {
        return void toast.error(
          'No hay producto disponible en este almacén para repartir.',
        )
      }
      return setOpen({ kind: 'next', assignment })
    }
    setOpen({ kind: action, assignment })
  }

  return {
    open,
    onAction,
    assign: () => setOpen({ kind: 'assign' }),
    close: () => setOpen(undefined),
  }
}
