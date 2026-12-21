import { describe, expect, test } from 'bun:test'

import {
  importHeaders,
  columnRules,
  importTemplate,
  modeBanners,
} from '#/modules/product-import/lib/csv-template'

describe('catalog import copy', () => {
  test('the template still asks for precio_venta and stock_minimo', () => {
    expect(importHeaders.catalog).toContain('precio_venta')
    expect(importHeaders.catalog).toContain('stock_minimo')
    expect(importTemplate('catalog').split('\r\n')[0]).toContain(
      'precio_venta,stock_minimo',
    )
  })

  test('the dialog no longer says precio_venta and stock_minimo are not saved', () => {
    expect(modeBanners.catalog).not.toMatch(/no se guardan/i)
    expect(modeBanners.catalog).toContain('precio_venta')
    expect(modeBanners.catalog).toContain('stock_minimo')
    expect(modeBanners.catalog).toMatch(/se guardan en el almacén/i)
  })
})

describe('managed categories in the CSV copy', () => {
  test('the rules and the example row use the given categories', () => {
    expect(columnRules('catalog', ['Quesos', 'Jugos'])).toContain(
      'Categorías: Quesos, Jugos.',
    )
    expect(importTemplate('catalog', ['Quesos'])).toContain(',Quesos,piezas,')
  })

  test('with no categories nothing is invented', () => {
    expect(columnRules('catalog', [])).toContain('Aún no hay categorías')
    expect(importTemplate('catalog')).toContain('producto,,piezas,')
  })

  test('the stock rules and template stay as they were', () => {
    expect(columnRules('stock', [])).toContain('Almacenes: Centro, Norte, Sur.')
    expect(importTemplate('stock')).toContain('BEB-001,Sur,cajas,10')
  })
})
