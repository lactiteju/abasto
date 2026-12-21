import { useActionRunner } from '#/hooks/use-action-runner'
import {
  assignRiderFn,
  cancelDeliveryFn,
  markDeliveredFn,
  markOnTheWayFn,
  setDeliveryCutoffFn,
  setDeliveryEnabledFn,
  setWarehouseDeliveryFn,
} from '#/modules/deliveries/server/deliveries'

/** Owner actions of Configuración: the flag, a warehouse's location and rings. */
export function useDeliverySettings() {
  const run = useActionRunner()
  return {
    pending: run.pending,
    setEnabled: (enabled: boolean) =>
      run(() => setDeliveryEnabledFn({ data: { enabled } }), {
        success: enabled
          ? 'Reparto a domicilio activado.'
          : 'Reparto a domicilio desactivado.',
      }),
    setCutoff: (cutoff: string) =>
      run(() => setDeliveryCutoffFn({ data: { cutoff } }), {
        success: 'Hora de corte guardada.',
      }),
    saveWarehouse: (input: {
      warehouseId: string
      latitude: number | null
      longitude: number | null
      rings: Array<{ maxKm: number; feeCents: number }>
    }) =>
      run(() => setWarehouseDeliveryFn({ data: input }), {
        success: 'Zonas de reparto guardadas.',
      }),
  }
}

/** Counter actions on one delivery order; the page reloads afterwards. */
export function useDeliveryActions() {
  const run = useActionRunner()
  return {
    pending: run.pending,
    assign: (orderId: string, riderId: string) =>
      run(() => assignRiderFn({ data: { orderId, riderId } }), {
        success: 'Repartidor asignado.',
      }),
    onTheWay: (orderId: string) =>
      run(() => markOnTheWayFn({ data: { orderId } }), {
        success: 'Pedido en camino.',
      }),
    delivered: (orderId: string) =>
      run(() => markDeliveredFn({ data: { orderId } }), {
        success: 'Pedido entregado y cobrado en caja.',
      }),
    cancel: (orderId: string) =>
      run(() => cancelDeliveryFn({ data: { orderId } }), {
        success: 'Pedido cancelado.',
      }),
  }
}
