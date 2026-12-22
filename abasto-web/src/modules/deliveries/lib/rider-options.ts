/** Riders of the assign dialog: what each already carries that day, or why not. */
import type { PlanRunView } from '#/modules/deliveries/services/delivery-plans'
import { formatKm } from '#/modules/routes/lib/route-format'

export type RiderOption = {
  id: string
  name: string
  blocked: boolean
  note: string
}

export function riderOptions(
  riders: ReadonlyArray<{ id: string; name: string; onRoute: boolean }>,
  runs: ReadonlyArray<
    Pick<PlanRunView, 'riderId' | 'distanceKm'> & {
      stops: ReadonlyArray<Pick<PlanRunView['stops'][number], 'status'>>
    }
  >,
): RiderOption[] {
  const options = riders.map(({ id, name, onRoute }) => {
    const run = runs.find(({ riderId }) => riderId === id)
    if (run?.stops.some(({ status }) => status !== 'Pendiente')) {
      return { id, name, blocked: true, note: 'Ya salió a repartir este día' }
    }
    if (onRoute) {
      return {
        id,
        name,
        blocked: true,
        note: 'Tiene una venta en ruta: liquídala primero',
      }
    }
    const count = run?.stops.length ?? 0
    if (!count) return { id, name, blocked: false, note: 'Libre' }
    const km = run?.distanceKm ? ` · ${formatKm(run.distanceKm)}` : ''
    return {
      id,
      name,
      blocked: false,
      note: `Ya lleva ${count} ${count === 1 ? 'pedido' : 'pedidos'}${km}`,
    }
  })
  return options.sort((a, b) => Number(a.blocked) - Number(b.blocked))
}
