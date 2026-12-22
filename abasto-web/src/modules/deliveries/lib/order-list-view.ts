/** Pure view of the Pedidos tab: days, filters, search and the next step of a selection. */
import { orderCode } from '#/modules/counter/lib/order-format'
import { addDays } from '#/modules/deliveries/lib/delivery-date'
import type { OrderStage } from '#/modules/deliveries/lib/order-stage'
import type {
  DeliveryDay,
  DeliveryDays,
} from '#/modules/deliveries/services/delivery-days'

export type OrderFilter = 'waiting' | 'out' | 'done' | 'all'

export const orderFilters: ReadonlyArray<{
  value: OrderFilter
  label: string
}> = [
  { value: 'waiting', label: 'Por salir' },
  { value: 'out', label: 'Con repartidor' },
  { value: 'done', label: 'Terminados' },
  { value: 'all', label: 'Todos' },
]

type Staged = { stage: OrderStage }
type Listed = Staged & {
  orderId: string
  customerName: string
  address: string
}

function groupOf({ kind }: OrderStage): Exclude<OrderFilter, 'all'> {
  if (kind === 'review' || kind === 'ready') return 'waiting'
  return kind === 'assigned' || kind === 'on-route' ? 'out' : 'done'
}

export function countByFilter(
  rows: ReadonlyArray<Staged>,
): Record<OrderFilter, number> {
  const counts = { waiting: 0, out: 0, done: 0, all: rows.length }
  for (const { stage } of rows) counts[groupOf(stage)] += 1
  return counts
}

/** Filter shown until staff pick one: where there is something to do. */
export function openingFilter(
  counts: Record<OrderFilter, number>,
): OrderFilter {
  if (counts.waiting || !counts.all) return 'waiting'
  return counts.out ? 'out' : 'all'
}

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

export function filterOrders<T extends Listed>(
  rows: ReadonlyArray<T>,
  filter: OrderFilter,
  query: string,
): T[] {
  const text = normalize(query)
  return rows.filter(
    (row) =>
      (filter === 'all' || groupOf(row.stage) === filter) &&
      [row.customerName, orderCode(row.orderId), row.address].some((value) =>
        normalize(value).includes(text),
      ),
  )
}

/** What the picked orders need next: all of them ready before a rider takes them. */
export function selectionStep(
  picked: ReadonlyArray<Staged>,
): 'ready' | 'assign' | null {
  if (!picked.length) return null
  return picked.every(({ stage }) => stage.kind === 'ready')
    ? 'assign'
    : 'ready'
}

/** The order to review after `orderId`: the following one, or the first one left. */
export function nextToReview<T extends Listed>(
  rows: ReadonlyArray<T>,
  orderId: string,
): T | undefined {
  const at = rows.findIndex((row) => row.orderId === orderId)
  return [...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0))].find(
    (row) => row.orderId !== orderId && row.stage.kind === 'review',
  )
}

const shortDay = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

/** "Hoy", "Mañana" or "Lun 21 dic". */
export function dayLabel(date: string, today: string) {
  if (date === today) return 'Hoy'
  if (date === addDays(today, 1)) return 'Mañana'
  const text = shortDay
    .formatToParts(new Date(`${date}T00:00:00Z`))
    .filter(({ type }) => type !== 'literal')
    .map(({ value }) => value.replace('.', ''))
    .join(' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export type DayChip = {
  date: string
  label: string
  /** Orders still without a rider. */
  waiting: number
  out: number
  late: boolean
  selected: boolean
}

/** Days with open orders, plus today, tomorrow and the open day. */
export function dayChips(data: DeliveryDays, selected: string): DayChip[] {
  const { today } = data
  // A day left with only unsettled deliveries has nothing to plan.
  const known = new Map(
    data.days
      .filter(({ review, ready, out }) => review + ready + out > 0)
      .map((day) => [day.date, day]),
  )
  const dates = new Set([...known.keys(), today, addDays(today, 1), selected])
  return [...dates].sort().map((date) => {
    const day = known.get(date)
    const waiting = day ? day.review + day.ready : 0
    return {
      date,
      label: dayLabel(date, today),
      waiting,
      out: day?.out ?? 0,
      late: date < today && waiting > 0,
      selected: date === selected,
    }
  })
}

export const waitingTotal = (
  days: ReadonlyArray<Pick<DeliveryDay, 'review' | 'ready'>>,
) => days.reduce((sum, { review, ready }) => sum + review + ready, 0)
