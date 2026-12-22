import { describe, expect, test } from 'bun:test'
import {
  countByFilter,
  dayChips,
  filterOrders,
  nextToReview,
  openingFilter,
  selectionStep,
  waitingTotal,
} from '#/modules/deliveries/lib/order-list-view'
import type { OrderStageKind } from '#/modules/deliveries/lib/order-stage'

const row = (
  orderId: string,
  kind: OrderStageKind,
  customerName = orderId,
) => ({
  orderId,
  customerName,
  address: 'Calle Morelos 45, Tejupilco',
  stage: { kind, label: '', tone: 'gray' as const },
})

const rows = [
  row('aaaaaaaa-1', 'review', 'Cremería Güero'),
  row('bbbbbbbb-2', 'ready'),
  row('cccccccc-3', 'assigned'),
  row('dddddddd-4', 'on-route'),
  row('eeeeeeee-5', 'delivered'),
  row('ffffffff-6', 'not-delivered'),
  row('99999999-7', 'cancelled'),
]
const ids = (list: ReadonlyArray<{ orderId: string }>) =>
  list.map(({ orderId }) => orderId.at(-1)).join('')

describe('filters', () => {
  test('group the stages and count them', () => {
    expect(countByFilter(rows)).toEqual({
      waiting: 2,
      out: 2,
      done: 3,
      all: 7,
    })
    expect(ids(filterOrders(rows, 'waiting', ''))).toBe('12')
    expect(ids(filterOrders(rows, 'out', ''))).toBe('34')
    expect(ids(filterOrders(rows, 'done', ''))).toBe('567')
    expect(ids(filterOrders(rows, 'all', ''))).toBe('1234567')
  })

  test('open where there is work', () => {
    expect(openingFilter(countByFilter(rows))).toBe('waiting')
    expect(openingFilter(countByFilter(rows.slice(2)))).toBe('out')
    expect(openingFilter(countByFilter(rows.slice(4)))).toBe('all')
    expect(openingFilter(countByFilter([]))).toBe('waiting')
  })

  test('search by customer, code or address, without accents or case', () => {
    expect(ids(filterOrders(rows, 'all', 'cremeria guero'))).toBe('1')
    expect(ids(filterOrders(rows, 'all', 'ped-bbbb'))).toBe('2')
    expect(ids(filterOrders(rows, 'all', 'morelos'))).toBe('1234567')
    expect(ids(filterOrders(rows, 'out', 'cremeria'))).toBe('')
  })
})

describe('selection', () => {
  test('any order to review asks for «listo» first; all ready can be assigned', () => {
    expect(selectionStep([])).toBeNull()
    expect(selectionStep(rows.slice(0, 2))).toBe('ready')
    expect(selectionStep(rows.slice(1, 2))).toBe('assign')
  })

  test('the review goes on with the following order, then from the top', () => {
    const list = [row('a', 'review'), row('b', 'ready'), row('c', 'review')]
    expect(nextToReview(list, 'a')?.orderId).toBe('c')
    expect(nextToReview(list, 'c')?.orderId).toBe('a')
    expect(nextToReview(list.slice(1), 'c')).toBeUndefined()
  })
})

describe('days', () => {
  const day = (date: string, review: number, ready = 0, out = 0) => ({
    date,
    review,
    ready,
    out,
  })
  const data = {
    today: '2026-12-22',
    days: [
      day('2026-12-19', 1),
      day('2026-12-21', 4, 2, 1),
      day('2026-12-26', 1),
    ],
  }

  test('days with work plus today and tomorrow; overdue ones are late', () => {
    expect(
      dayChips(data, '2026-12-22').map(({ label, waiting, late }) => [
        label,
        waiting,
        late,
      ]),
    ).toEqual([
      ['Sáb 19 dic', 1, true],
      ['Lun 21 dic', 6, true],
      ['Hoy', 0, false],
      ['Mañana', 0, false],
      ['Sáb 26 dic', 1, false],
    ])
  })

  test('an overdue day with nothing left to send is not late', () => {
    const chips = dayChips(
      { today: '2026-12-22', days: [day('2026-12-21', 0, 0, 2)] },
      '2026-12-22',
    )
    expect(chips[0]).toMatchObject({ waiting: 0, out: 2, late: false })
  })

  test('a day with only unsettled deliveries gets no chip', () => {
    const chips = dayChips(
      { today: '2026-12-22', days: [day('2026-12-20', 0)] },
      '2026-12-22',
    )
    expect(chips.map(({ label }) => label)).toEqual(['Hoy', 'Mañana'])
  })

  test('the open day is always there', () => {
    expect(
      dayChips(data, '2027-01-04').filter(({ selected }) => selected),
    ).toMatchObject([{ date: '2027-01-04', label: 'Lun 4 ene' }])
  })

  test('orders still without a rider over every day', () => {
    expect(waitingTotal(data.days)).toBe(8)
  })
})
