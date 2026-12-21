/** Pure stage of a delivery order in the Pedidos list (what staff see at a glance). */

export type OrderStageKind =
  | 'review'
  | 'ready'
  | 'assigned'
  | 'on-route'
  | 'delivered'
  | 'not-delivered'
  | 'cancelled'

export type OrderStage = {
  kind: OrderStageKind
  label: string
  tone: 'gray' | 'amber' | 'blue' | 'green' | 'red'
}

export type StageInput = {
  orderStatus: string
  deliveryStatus: string
  readyAt: Date | null
  riderName: string | null
  /** Stop of the order in the day's plan, when it has one. */
  stopStatus: 'Pendiente' | 'Entregado' | 'No entregado' | null
  /** Some stop of the order's run was already marked (the rider is out). */
  runStarted: boolean
}

/**
 * Review → Listo → Asignado a X (leaves with a rider, not started) → En camino
 * (the rider is out) → Entregado / No entregado; Cancelado wins over the rest.
 */
export function orderStage(input: StageInput): OrderStage {
  if (input.orderStatus === 'Cancelado' || input.orderStatus === 'Vencido') {
    return { kind: 'cancelled', label: 'Cancelado', tone: 'gray' }
  }
  if (
    input.stopStatus === 'Entregado' ||
    input.deliveryStatus === 'Entregado'
  ) {
    return { kind: 'delivered', label: 'Entregado', tone: 'green' }
  }
  if (input.stopStatus === 'No entregado') {
    return { kind: 'not-delivered', label: 'No entregado', tone: 'red' }
  }
  if (input.deliveryStatus === 'En camino') {
    return input.runStarted
      ? { kind: 'on-route', label: 'En camino', tone: 'blue' }
      : {
          kind: 'assigned',
          label: `Asignado a ${input.riderName ?? 'repartidor'}`,
          tone: 'blue',
        }
  }
  return input.readyAt
    ? { kind: 'ready', label: 'Listo', tone: 'green' }
    : { kind: 'review', label: 'Por revisar', tone: 'amber' }
}

/** Only a ready order still waiting for a rider can be picked for assignment. */
export const isAssignable = (stage: OrderStage) => stage.kind === 'ready'

/** Staff can still lower or remove products until a rider takes the order. */
export const isEditable = (stage: OrderStage) =>
  stage.kind === 'review' || stage.kind === 'ready'

/** «Hace 2 min» for the last signal of a rider; null when there is none. */
export function signalLabel(at: Date | null, nowDate: Date) {
  if (!at) return null
  const minutes = Math.max(
    0,
    Math.floor((nowDate.getTime() - at.getTime()) / 60000),
  )
  if (minutes < 1) return 'hace un momento'
  if (minutes < 60) return `hace ${minutes} min`
  return `hace ${Math.floor(minutes / 60)} h`
}

/** No signal for more than ten minutes is worth a warning. */
export const isStaleSignal = (at: Date | null, nowDate: Date) =>
  at !== null && nowDate.getTime() - at.getTime() > 10 * 60000
