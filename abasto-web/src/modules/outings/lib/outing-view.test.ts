import { describe, expect, test } from 'bun:test'
import {
  deliveryStatus,
  outingKindLabel,
  outingList,
  outingMap,
  runCashLabel,
} from '#/modules/outings/lib/outing-view'
import type { DeliveryOuting } from '#/modules/outings/services/delivery-outings'
import type { AssignmentDetail } from '#/modules/riders/services/assignment-reads'
import type { LiveRoute } from '#/modules/riders/services/rider-live'

const today = '2026-12-21'
type StopStatus = DeliveryOuting['stops'][number]['status']

const stop = (status: StopStatus, settled = false) => ({
  id: crypto.randomUUID(),
  orderId: 'o',
  position: 0,
  status,
  reason: null,
  cashReportedCents: null,
  markedAt: null,
  resolution: null,
  settledAt: settled ? new Date() : null,
  customerName: 'Norte',
  address: 'Calle',
  latitude: 1,
  longitude: 2,
  totalCents: 100,
  cashTenderedCents: null,
})

const run = (
  id: string,
  date: string,
  stops: DeliveryOuting['stops'],
  riderId = 'luis',
): DeliveryOuting => ({
  id,
  date,
  riderId,
  riderName: 'Luis',
  color: '#c81d4e',
  riderAssignmentId: null,
  geometry: null,
  distanceKm: null,
  durationMin: null,
  computedAt: null,
  stops,
})

const sale = (
  id: string,
  status: AssignmentDetail['status'],
  at: string,
  riderId = 'luis',
) =>
  ({
    id,
    riderId,
    riderName: 'Luis',
    status,
    createdAt: new Date(`${at}T18:00:00Z`),
    closedAt: status === 'En ruta' ? null : new Date(`${at}T20:00:00Z`),
  }) as AssignmentDetail

describe('delivery status', () => {
  test.each([
    ['2026-12-22', [stop('Pendiente')], 'Programada', 'gray'],
    ['2026-12-22', [stop('Entregado')], 'Por liquidar', 'amber'],
    ['2026-12-22', [stop('Entregado', true)], 'Terminada', 'green'],
    [today, [stop('Pendiente'), stop('Entregado')], 'En ruta', 'blue'],
    ['2026-12-19', [stop('Pendiente')], 'En ruta', 'blue'],
    [today, [stop('Entregado'), stop('No entregado')], 'Por liquidar', 'amber'],
    [
      today,
      [stop('Entregado', true), stop('No entregado')],
      'Terminada',
      'green',
    ],
  ] as const)('%s → %#', (date, stops, label, tone) => {
    expect(deliveryStatus(run('r', date, [...stops]), today)).toEqual({
      label,
      tone,
    })
  })
})

describe('outing list', () => {
  test('open first, then newest first; a rider with both kinds gives two rows', () => {
    const list = outingList({
      today,
      sales: [
        sale('settled', 'Liquidada', today),
        sale('old-open', 'En ruta', '2026-12-18'),
      ],
      deliveries: [
        run('done', '2026-12-20', [stop('Entregado', true)]),
        run('today', today, [stop('Pendiente')]),
        run('next', '2026-12-22', [stop('Pendiente')]),
      ],
    })
    expect(list.map((o) => [o.id, o.open])).toEqual([
      ['next', true],
      ['today', true],
      ['old-open', true],
      ['settled', false],
      ['done', false],
    ])
    expect(list.map((o) => outingKindLabel[o.kind])).toEqual([
      'Entrega de pedidos',
      'Entrega de pedidos',
      'Venta en ruta',
      'Venta en ruta',
      'Entrega de pedidos',
    ])
  })
})

describe('outing map', () => {
  const live: LiveRoute[] = [
    {
      assignmentId: 'sale',
      riderId: 'luis',
      riderName: 'Luis',
      startedAt: new Date(),
      route: {
        id: 'route',
        name: 'Norte',
        color: '#2f6b5a',
        path: { type: 'LineString', coordinates: [[1, 2]] },
        points: [
          { id: 'p', latitude: 5, longitude: 6, label: 'A', visited: false },
        ],
      },
    },
  ]
  const runs = [run('run', today, [stop('Pendiente')])]
  const now = new Date()
  const positions = [
    {
      riderId: 'luis',
      latitude: 1,
      longitude: 2,
      recordedAt: now,
      heading: null,
    },
  ]
  const map = (selectedId?: string) =>
    outingMap({ live, runs, positions, now, selectedId })

  test('one car per rider and both kinds on one map', () => {
    const view = map()
    expect(view.cars).toHaveLength(1)
    expect(view.others.map(({ id }) => id)).toEqual(['sale', 'run'])
    expect(view.pins.map((pin) => pin.latitude)).toEqual([1])
    expect(view.selected).toBeUndefined()
  })

  test('the selected outing gets its path and pins', () => {
    const view = map('sale')
    expect(view.selected).toEqual({
      id: 'sale',
      color: '#2f6b5a',
      path: [[1, 2]],
    })
    expect(view.pins.map((pin) => pin.latitude)).toEqual([5])
    expect(view.others.map(({ id }) => id)).toEqual(['run'])
    expect(map('run').cars[0].color).toBe('#c81d4e')
    expect(view.cars[0].color).toBe('#2f6b5a')
  })
})

test('a finished future run goes below older open ones', () => {
  const list = outingList({
    today,
    sales: [],
    deliveries: [
      run('future-done', '2026-12-23', [stop('Entregado', true)]),
      run('past-unsettled', '2026-12-19', [stop('Entregado')]),
    ],
  })
  expect(list.map(({ id, open }) => [id, open])).toEqual([
    ['past-unsettled', true],
    ['future-done', false],
  ])
})

test('cash of a run: what is left to collect, then what the rider reported', () => {
  const pending = stop('Pendiente')
  const delivered = { ...stop('Entregado'), cashReportedCents: 90 }
  expect(runCashLabel([pending, pending])).toBe('$2.00 por cobrar')
  expect(runCashLabel([delivered, pending])).toBe(
    'Efectivo reportado $0.90 de $1.00 · $1.00 por cobrar',
  )
  expect(runCashLabel([delivered])).toBe('Efectivo reportado $0.90 de $1.00')
  expect(runCashLabel([stop('No entregado')])).toBe('Sin efectivo por cobrar')
})
