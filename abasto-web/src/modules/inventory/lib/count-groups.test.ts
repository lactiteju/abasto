import { describe, expect, test } from 'bun:test'
import {
  countGroupKey,
  groupForCount,
  nameFamily,
} from '#/modules/inventory/lib/count-groups'

const collator = new Intl.Collator('es', { sensitivity: 'base' })

describe('count groups', () => {
  test('family is the first two words plus the measure', () => {
    expect(nameFamily('Yoghurt Batido Fresa 125 g')).toBe(
      'yoghurt batido|125 g',
    )
    expect(nameFamily('Saborizada Vaquitas Fresa 180 ml')).toBe(
      'saborizada vaquitas|180 ml',
    )
    expect(nameFamily('Leche Entera 1L')).toBe('leche entera|1 l')
    expect(nameFamily('Leche Entera 1 Lt')).toBe('leche entera|1 l')
    expect(nameFamily('Crema')).toBe('crema|')
  })

  test('same family, different measure or words → different groups', () => {
    const key = (name: string) => countGroupKey({ name })
    expect(key('Yoghurt Batido Fresa 125 g')).toBe(
      key('Yoghurt Batido Vainilla 125 g'),
    )
    expect(key('Yoghurt Batido 125 g')).not.toBe(key('Yoghurt Bebible 220 g'))
    expect(key('Saborizada Alpura Fresa 1 L')).not.toBe(
      key('Saborizada Vaquitas Fresa 180 ml'),
    )
    expect(key('Leche Entera 1 L')).not.toBe(key('Leche Entera 200 ml'))
  })

  test('the category separates groups too, and is optional', () => {
    expect(countGroupKey({ name: 'Crema 1 L', category: 'Lácteos' })).not.toBe(
      countGroupKey({ name: 'Crema 1 L', category: 'Bebidas' }),
    )
    expect(countGroupKey({ name: 'Crema 1 L', category: null })).toBe(
      countGroupKey({ name: 'Crema 1 L' }),
    )
  })

  test('orders by group and marks where each new group starts', () => {
    const rows = [
      { name: 'Yoghurt Bebible Fresa 220 g' },
      { name: 'Yoghurt Batido Vainilla 125 g' },
      { name: 'Yoghurt Batido Fresa 125 g' },
    ]
    const grouped = groupForCount(rows, collator)
    expect(grouped.rows.map((r) => r.name)).toEqual([
      'Yoghurt Batido Fresa 125 g',
      'Yoghurt Batido Vainilla 125 g',
      'Yoghurt Bebible Fresa 220 g',
    ])
    expect(grouped.breaks).toEqual([2])
    expect(groupForCount([], collator)).toEqual({ rows: [], breaks: [] })
    expect(groupForCount(rows.slice(0, 1), collator).breaks).toEqual([])
  })
})
