import { describe, expect, test } from 'bun:test'
import {
  changeDue,
  dayTotals,
  mapPoints,
  parsePlanDate,
  shiftStop,
  startedRiderIds,
  UNASSIGNED_COLOR,
} from '#/modules/deliveries/lib/plan-view'
import type {
  PlanRunView,
  PlanStopView,
  UnplannedOrderView,
} from '#/modules/deliveries/services/delivery-plans'

const stop = (id: string, totalCents: number): PlanStopView => ({
  id,
  orderId: `o-${id}`,
  position: 0,
  status: 'Pendiente',
  reason: null,
  cashReportedCents: null,
  markedAt: null,
  resolution: null,
  settledAt: null,
  customerName: `Cliente ${id}`,
  address: 'Calle',
  latitude: 18.9,
  longitude: -100.1,
  totalCents,
  cashTenderedCents: null,
})

const run = (stops: PlanStopView[]): PlanRunView => ({
  id: 'r1',
  riderId: 'rider',
  riderName: 'Ana',
  color: '#123456',
  riderAssignmentId: null,
  geometry: null,
  distanceKm: null,
  durationMin: null,
  computedAt: null,
  stops,
})

const loose = (totalCents: number): UnplannedOrderView => ({
  orderId: 'x',
  customerName: 'Suelto',
  address: 'Calle',
  latitude: 18.8,
  longitude: -100.2,
  totalCents,
  cashTenderedCents: null,
})

describe('plan view helpers', () => {
  test('dayTotals adds planned stops and loose orders', () => {
    const plan = { runs: [run([stop('a', 1000), stop('b', 500)])] }
    expect(dayTotals(plan, [loose(250)])).toEqual({
      orders: 3,
      totalCents: 1750,
    })
    expect(dayTotals(null, [loose(250)])).toEqual({
      orders: 1,
      totalCents: 250,
    })
  })

  test('changeDue only when the customer pays with more than the total', () => {
    expect(changeDue({ totalCents: 1000, cashTenderedCents: 2000 })).toBe(1000)
    expect(changeDue({ totalCents: 1000, cashTenderedCents: 1000 })).toBeNull()
    expect(changeDue({ totalCents: 1000, cashTenderedCents: null })).toBeNull()
  })

  test('shiftStop swaps neighbours and stops at the ends', () => {
    expect(shiftStop(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(shiftStop(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b'])
    expect(shiftStop(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c'])
    expect(shiftStop(['a', 'b', 'c'], 'c', 1)).toEqual(['a', 'b', 'c'])
    expect(shiftStop(['a', 'b'], 'zzz', 1)).toEqual(['a', 'b'])
  })

  test('mapPoints numbers stops per run and grays loose orders', () => {
    const points = mapPoints([run([stop('a', 1), stop('b', 1)])], [loose(1)])
    expect(points.map((p) => [p.text, p.color])).toEqual([
      ['1', '#123456'],
      ['2', '#123456'],
      ['·', UNASSIGNED_COLOR],
    ])
  })

  test('parsePlanDate accepts real calendar days only', () => {
    expect(parsePlanDate('2026-12-23')).toBe('2026-12-23')
    expect(parsePlanDate('2026-02-30')).toBeUndefined()
    expect(parsePlanDate('mañana')).toBeUndefined()
    expect(parsePlanDate(undefined)).toBeUndefined()
  })
})

describe('monitoring helpers', () => {
  test('monitorPoints colors by status and progressLabel counts marks', async () => {
    const { monitorPoints, progressLabel } =
      await import('#/modules/deliveries/lib/plan-view')
    const mk = (status: string) =>
      ({ latitude: 1, longitude: 2, customerName: 'C', status }) as never
    const sample = {
      riderName: 'Luis',
      color: '#111111',
      stops: [mk('Entregado'), mk('No entregado'), mk('Pendiente')],
    } as never
    expect(monitorPoints([sample]).map((p) => p.color)).toEqual([
      '#2f6b5a',
      '#a3173f',
      '#111111',
    ])
    expect(progressLabel(sample)).toBe('2 de 3')
  })
})

describe('startedRiderIds', () => {
  const marked = (status: 'Pendiente' | 'Entregado' | 'No entregado') => ({
    status,
  })
  test('lists riders with at least one mark', () => {
    const runs = [
      { riderId: 'a', stops: [marked('Pendiente'), marked('Entregado')] },
      { riderId: 'b', stops: [marked('Pendiente')] },
      { riderId: 'c', stops: [marked('No entregado')] },
    ] as never
    expect([...startedRiderIds(runs)].sort()).toEqual(['a', 'c'])
  })
})
