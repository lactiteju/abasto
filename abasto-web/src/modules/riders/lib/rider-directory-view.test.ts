import { describe, expect, test } from 'bun:test'

import { outLabel, runStatus } from './rider-directory-view'

describe('rider directory view', () => {
  test('says which kind of outing the rider is on', () => {
    expect(outLabel({ sale: false, delivery: false })).toBeNull()
    expect(outLabel({ sale: true, delivery: false })).toBe('Venta en ruta')
    expect(outLabel({ sale: false, delivery: true })).toBe('Entrega de pedidos')
    expect(outLabel({ sale: true, delivery: true })).toBe('Venta y entrega')
  })

  test('a run is scheduled, on the way, to be settled or finished', () => {
    const today = '2026-03-10'
    const run = (date: string, pending: number, unsettled: number) =>
      runStatus({ date, summary: { pending, unsettled } }, today).label
    expect(run('2026-03-11', 1, 0)).toBe('Programada')
    expect(run('2026-03-09', 1, 1)).toBe('En reparto')
    expect(run(today, 0, 1)).toBe('Por liquidar')
    expect(run(today, 0, 0)).toBe('Terminada')
  })
})
