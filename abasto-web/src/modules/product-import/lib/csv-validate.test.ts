import { describe, expect, test } from 'bun:test'

import { previewImport } from '#/modules/product-import/lib/csv-validate'
import { importHeaders } from '#/modules/product-import/lib/csv-template'

const preview = (category: string, categories: Array<string>) =>
  previewImport(
    `${importHeaders.catalog.join(',')}\nNUE-1,Nombre,,Desc,${category},piezas,Caja,12,,10.00,0`,
    'catalog',
    {
      products: [],
      hasStockHistory: () => false,
      categories,
      baseUnits: ['piezas'],
      importedFingerprints: new Set(),
    },
  ).rows[0]

describe('catalog row category', () => {
  test('matches ignoring case and keeps the managed spelling', () => {
    expect(preview('lácteos', ['Lácteos']).product?.category).toBe('Lácteos')
  })

  test.each([
    [['Lácteos'], 'Categoría inválida: usa Lácteos.'],
    [['A', 'B', 'C'], 'Categoría inválida: usa A, B o C.'],
    [[], 'Aún no hay categorías: créalas en «Categorías» antes de importar.'],
  ])('rejects an unlisted category with %p', (categories, message) => {
    expect(preview('Botanas', categories).errors).toEqual([message])
  })
})
