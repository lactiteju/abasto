import { describe, expect, test } from 'bun:test'
import {
  isAssignable,
  isEditable,
  isStaleSignal,
  orderStage,
  signalLabel,
} from '#/modules/deliveries/lib/order-stage'
import type { StageInput } from '#/modules/deliveries/lib/order-stage'

const base: StageInput = {
  orderStatus: 'Reservado',
  deliveryStatus: 'Pendiente',
  readyAt: null,
  riderName: null,
  stopStatus: null,
  runStarted: false,
}
const stage = (patch: Partial<StageInput>) => orderStage({ ...base, ...patch })

describe('orderStage', () => {
  test('review until ready, then ready', () => {
    expect(stage({}).label).toBe('Por revisar')
    expect(stage({ readyAt: new Date() }).label).toBe('Listo')
  })

  test('assigned to the rider until their run starts, then on route', () => {
    const out = { deliveryStatus: 'En camino', riderName: 'Luis' }
    expect(stage(out).label).toBe('Asignado a Luis')
    expect(
      stage({ ...out, runStarted: true, stopStatus: 'Pendiente' }).label,
    ).toBe('En camino')
  })

  test('delivered, not delivered and cancelled', () => {
    expect(stage({ stopStatus: 'Entregado' }).kind).toBe('delivered')
    expect(stage({ deliveryStatus: 'Entregado' }).kind).toBe('delivered')
    expect(stage({ stopStatus: 'No entregado' }).kind).toBe('not-delivered')
    expect(
      stage({ orderStatus: 'Cancelado', stopStatus: 'No entregado' }).kind,
    ).toBe('cancelled')
  })

  test('only ready orders are assignable; only waiting ones editable', () => {
    expect(isAssignable(stage({ readyAt: new Date() }))).toBe(true)
    expect(isAssignable(stage({}))).toBe(false)
    expect(isEditable(stage({}))).toBe(true)
    expect(isEditable(stage({ deliveryStatus: 'En camino' }))).toBe(false)
  })
})

describe('signal', () => {
  const nowDate = new Date('2026-12-22T10:00:00Z')
  test('labels and staleness', () => {
    expect(signalLabel(null, nowDate)).toBeNull()
    expect(signalLabel(new Date('2026-12-22T09:58:00Z'), nowDate)).toBe(
      'hace 2 min',
    )
    expect(isStaleSignal(new Date('2026-12-22T09:58:00Z'), nowDate)).toBe(false)
    expect(isStaleSignal(new Date('2026-12-22T09:40:00Z'), nowDate)).toBe(true)
    expect(isStaleSignal(null, nowDate)).toBe(false)
  })
})
