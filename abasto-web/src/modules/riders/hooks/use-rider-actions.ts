import { useActionRunner } from '#/hooks/use-action-runner'
import {
  assignRiderFn,
  cancelAssignmentFn,
  createRiderFn,
  editAssignmentLoadFn,
  editSettlementFn,
  rechargeAssignmentFn,
  setRiderActiveFn,
  settleAssignmentFn,
  updateRiderFn,
} from '#/modules/riders/server/riders'
import type { AssignInput } from '#/modules/riders/lib/assign-draft'
import type { EditLoadInput } from '#/modules/riders/lib/edit-load-draft'

export type RechargeInput = {
  assignmentId: string
  lines: AssignInput['lines']
}

type SettleInput = {
  assignmentId: string
  deliveredCents: number
  lines: Array<{
    lineId: string
    boxes: number
    units: number
    scrap?: number
  }>
}

/**
 * Write actions of Repartos. Each resolves to `{ data }` on success (the page
 * reloads) or to `undefined` after showing the server message as a toast.
 */
export function useRiderActions() {
  const run = useActionRunner()
  return {
    pending: run.pending,
    registerRider: (input: {
      warehouseId: string
      name: string
      phone: string
      username: string
      password: string
    }) => run(() => createRiderFn({ data: input }), 'Repartidor registrado.'),
    updateRider: (input: { riderId: string; name: string; phone: string }) =>
      run(() => updateRiderFn({ data: input }), 'Datos actualizados.'),
    setActive: (riderId: string, active: boolean) =>
      run(
        () => setRiderActiveFn({ data: { riderId, active } }),
        active ? 'Repartidor activado.' : 'Repartidor desactivado.',
      ),
    assign: (input: AssignInput) =>
      run(
        () => assignRiderFn({ data: input }),
        'Reparto asignado. El producto quedó apartado.',
      ),
    recharge: (input: RechargeInput) =>
      run(
        () => rechargeAssignmentFn({ data: input }),
        'Producto agregado a la ruta. Quedó apartado.',
      ),
    editLoad: (input: EditLoadInput) =>
      run(() => editAssignmentLoadFn({ data: input }), 'Carga actualizada.'),
    settle: (input: SettleInput) =>
      run(
        () => settleAssignmentFn({ data: input }),
        'Reparto liquidado. El dinero entregado quedó en la caja.',
      ),
    editSettlement: (input: SettleInput) =>
      run(
        () => editSettlementFn({ data: input }),
        'Venta corregida. Inventario y caja quedaron ajustados.',
      ),
    cancel: (assignmentId: string) =>
      run(
        () => cancelAssignmentFn({ data: { assignmentId } }),
        'Reparto cancelado. El producto regresó al almacén.',
      ),
  }
}
