/** Shapes of the /repartidores reads and how they are worded. */
import type { StatusTone } from '#/components/status-badge'
import type { RunSummary } from '#/modules/deliveries/lib/stop-marks'
import type { AssignmentStatus } from '#/modules/riders/db/schema'

export type RiderOut = { sale: boolean; delivery: boolean }

export type RiderDirectoryEntry = {
  id: string
  name: string
  phone: string | null
  active: boolean
  hasAccess: boolean
  /** Null without access, or when the actor cannot manage the warehouse. */
  username: string | null
  /** Active routes where this is the usual rider. */
  routes: Array<{ id: string; name: string }>
  out: RiderOut
}

export type RiderDirectory = {
  selectedId: string | null
  canManageRiders: boolean
  canGrantRiderAccess: boolean
  riders: Array<RiderDirectoryEntry>
}

export type RiderOuting = {
  id: string
  /** Business day (YYYY-MM-DD). */
  date: string
  /** Orders outings of the same day. */
  at: Date
} & (
  | {
      kind: 'sale'
      status: AssignmentStatus
      routeName: string | null
      differenceCents: number | null
    }
  | { kind: 'delivery'; summary: RunSummary }
)

export type RiderFile = {
  rider: { id: string; name: string }
  today: string
  outings: Array<RiderOuting>
}

export function outLabel({ sale, delivery }: RiderOut) {
  if (sale && delivery) return 'Venta y entrega'
  if (sale) return 'Venta en ruta'
  return delivery ? 'Entrega de pedidos' : null
}

export function runStatus(
  run: {
    date: string
    summary: Pick<RunSummary, 'pending' | 'unsettled'>
  },
  today: string,
): { label: string; tone: StatusTone } {
  if (run.summary.pending > 0) {
    return run.date > today
      ? { label: 'Programada', tone: 'gray' }
      : { label: 'En reparto', tone: 'blue' }
  }
  return run.summary.unsettled > 0
    ? { label: 'Por liquidar', tone: 'blue' }
    : { label: 'Terminada', tone: 'green' }
}
