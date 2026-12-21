import { describe, expect, test } from 'bun:test'

import {
  draftFromProduct,
  categoryError,
  emptyProductDraft,
  newProductCostErrors,
  productInputFromDraft,
  supplierChange,
  productPatchFromDraft,
  supplierCostErrors,
  routePayError,
} from '#/modules/catalog/lib/product-draft'
import { newPresentationDraft } from '#/modules/catalog/lib/presentation-draft'
import type { CatalogProduct } from '#/modules/catalog/lib/catalog-types'

const stored: CatalogProduct = {
  id: 'p1',
  sku: 'LEC-001',
  name: 'Leche entera',
  brand: 'Lala',
  description: '1 L',
  imageUrl: 'https://cdn.example.com/leche.png',
  category: 'Lácteos',
  unit: 'piezas',
  supplierId: 's1',
  supplierCode: 'ORA-77',
  listPricePerPiece: 12055,
  fixedDiscountPerPiece: 1000,
  promotionPerPiece: 500,
  routePayCents: 1250,
  published: false,
  archivedAt: null,
  createdAt: new Date(0),
  presentations: [],
}

describe('product draft ↔ service input', () => {
  test('a new product carries the presentations typed in the form, with the chosen default', () => {
    const rows = [
      {
        key: 'a',
        name: 'piezas',
        factor: 1,
        barcode: ' 7501 ',
        price: '',
        active: true,
      },
      {
        key: 'b',
        name: 'Caja',
        factor: 12,
        barcode: '',
        price: '',
        active: true,
      },
    ]
    const input = productInputFromDraft(
      { ...emptyProductDraft(), name: 'Leche', sku: 'L-1' },
      rows,
      'b',
    )
    expect(input.presentations).toEqual([
      {
        id: undefined,
        name: 'piezas',
        factor: 1,
        barcode: '7501',
        active: true,
      },
      { id: undefined, name: 'Caja', factor: 12, barcode: null, active: true },
    ])
    expect(input.defaultIndex).toBe(1)
  })

  test('a new product gets one active base presentation named after the unit', () => {
    const input = productInputFromDraft({
      ...emptyProductDraft(),
      name: 'Leche',
      sku: 'LEC-001',
      unit: 'cajas',
      barcode: ' 7500000000001 ',
      supplierId: 's1',
    })
    expect(input.presentations).toEqual([
      { name: 'cajas', factor: 1, barcode: '7500000000001', active: true },
    ])
    expect(input.defaultIndex).toBe(0)
    expect(input.supplierId).toBe('s1')
    expect(input).not.toHaveProperty('price')
    expect(input).not.toHaveProperty('min')
  })

  test('blank barcode and supplier become null', () => {
    const input = productInputFromDraft({
      ...emptyProductDraft(),
      name: 'Leche',
      sku: 'X',
    })
    expect(input.presentations[0]?.barcode).toBeNull()
    expect(input.supplierId).toBeNull()
  })

  test('the edit patch never carries unit, barcode or presentations', () => {
    const patch = productPatchFromDraft(draftFromProduct(stored))
    expect(patch).toEqual({
      routePayCents: 1250,
      name: 'Leche entera',
      sku: 'LEC-001',
      brand: 'Lala',
      description: '1 L',
      imageUrl: 'https://cdn.example.com/leche.png',
      category: 'Lácteos',
      supplierId: 's1',
      published: false,
      supplierCode: 'ORA-77',
    })
  })

  test('saving an edit never carries cost amounts, so Prices stays the source', () => {
    const patch = productPatchFromDraft(draftFromProduct(stored))
    expect(patch).not.toHaveProperty('listPricePerPiece')
    expect(patch).not.toHaveProperty('fixedDiscountPerPiece')
    expect(patch).not.toHaveProperty('promotionPerPiece')
  })

  test('a new product carries the typed cost amounts', () => {
    const input = productInputFromDraft({
      ...emptyProductDraft(),
      name: 'Leche',
      sku: 'X',
      listPrice: '2.5',
    })
    expect(input.listPricePerPiece).toBe(25000)
    expect(input.fixedDiscountPerPiece).toBe(0)
    expect(input.promotionPerPiece).toBe(0)
  })

  test('a product without photo edits as an empty field; blank saves as none', () => {
    const draft = draftFromProduct({ ...stored, imageUrl: null })
    expect(draft.imageUrl).toBe('')
    expect(productPatchFromDraft(draft).imageUrl).toBeNull()
    expect(
      productInputFromDraft({ ...emptyProductDraft(), imageUrl: '   ' })
        .imageUrl,
    ).toBeNull()
    expect(
      productInputFromDraft({
        ...emptyProductDraft(),
        imageUrl: ' https://cdn.example.com/a.png ',
      }).imageUrl,
    ).toBe('https://cdn.example.com/a.png')
  })

  test('a product without supplier edits as an empty select value', () => {
    expect(draftFromProduct({ ...stored, supplierId: null }).supplierId).toBe(
      '',
    )
    expect(
      productPatchFromDraft({ ...draftFromProduct(stored), supplierId: '' })
        .supplierId,
    ).toBeNull()
  })

  test('the supplier code loads into the draft and saves with the edit', () => {
    const draft = draftFromProduct(stored)
    expect(draft.supplierCode).toBe('ORA-77')
    expect(
      productPatchFromDraft({ ...draft, supplierCode: ' X1 ' }).supplierCode,
    ).toBe(' X1 ')
  })

  test('a new draft has no supplier terms', () => {
    const empty = emptyProductDraft()
    expect(empty).toMatchObject({
      supplierCode: '',
      listPrice: '',
      fixedDiscount: '',
      promotion: '',
    })
  })
})

describe('supplier terms validation', () => {
  const draft = emptyProductDraft()

  test('accepts blank and valid amounts', () => {
    expect(supplierCostErrors(draft)).toEqual({})
    expect(
      supplierCostErrors({
        ...draft,
        listPrice: '1.5',
        fixedDiscount: '0.2',
        promotion: '0.1',
      }),
    ).toEqual({})
  })

  test('reports each field with its parse message', () => {
    expect(supplierCostErrors({ ...draft, fixedDiscount: '0.12345' })).toEqual({
      fixedDiscount: 'Usa máximo 4 decimales.',
    })
    expect(supplierCostErrors({ ...draft, promotion: '-1' })).toEqual({
      promotion: 'El monto no puede ser negativo.',
    })
    expect(supplierCostErrors({ ...draft, listPrice: '1,5' })).toEqual({
      listPrice: 'Usa punto para los decimales, sin comas.',
    })
  })

  test('discount plus promotion above the list price is reported on the discount', () => {
    const above = {
      ...draft,
      listPrice: '1',
      fixedDiscount: '0.6',
      promotion: '0.41',
    }
    expect(supplierCostErrors(above)).toEqual({
      fixedDiscount:
        'El descuento y la promoción no pueden superar el costo por pieza.',
    })
    expect(supplierCostErrors({ ...above, promotion: '0.4' })).toEqual({})
  })
})

describe('new product cost and price', () => {
  const draft = {
    ...emptyProductDraft(),
    name: 'Agua',
    sku: 'A-1',
    listPrice: '10.5',
    fixedDiscount: '0.5',
    promotion: '0.25',
  }
  const piece = { ...newPresentationDraft(), name: 'Pieza', price: '15' }
  const box = { ...newPresentationDraft(), name: 'Caja', factor: 12, price: '' }

  test('sends the cost amounts and one price per presentation of the selected warehouse', () => {
    const input = productInputFromDraft(draft, [piece, box], piece.key, 'w1')
    expect(input).toMatchObject({
      listPricePerPiece: 105000,
      fixedDiscountPerPiece: 5000,
      promotionPerPiece: 2500,
      prices: { warehouseId: 'w1', cents: [1500, null] },
    })
    expect(
      productInputFromDraft(draft, [piece, box], piece.key),
    ).not.toHaveProperty('prices')
  })

  test('requires the cost and keeps the discount rule', () => {
    expect(newProductCostErrors(emptyProductDraft())).toEqual({
      listPrice: 'Escribe el costo por pieza.',
    })
    expect(newProductCostErrors(draft)).toEqual({})
    expect(
      newProductCostErrors({ ...draft, fixedDiscount: '10', promotion: '1' })
        .fixedDiscount,
    ).toBe('El descuento y la promoción no pueden superar el costo por pieza.')
  })
})

describe('choosing a supplier', () => {
  const suppliers = [
    { id: 's1', name: 'Aquafrut' },
    { id: 's2', name: 'Lala' },
  ]

  test('a blank brand, or one still equal to the previous supplier, follows the new one', () => {
    expect(supplierChange(emptyProductDraft(), 's1', suppliers)).toEqual({
      supplierId: 's1',
      brand: 'Aquafrut',
    })
    const followed = {
      ...emptyProductDraft(),
      supplierId: 's1',
      brand: 'Aquafrut',
    }
    expect(supplierChange(followed, 's2', suppliers).brand).toBe('Lala')
    expect(supplierChange(followed, '', suppliers).brand).toBe('')
  })

  test('a brand typed by hand is kept', () => {
    const typed = { ...emptyProductDraft(), supplierId: 's1', brand: 'Boing' }
    expect(supplierChange(typed, 's2', suppliers)).toEqual({
      supplierId: 's2',
      brand: 'Boing',
    })
  })
})

describe('route pay per box', () => {
  test('is typed in pesos and sent as cents; blank is zero', () => {
    expect(
      productPatchFromDraft({ ...emptyProductDraft(), routePay: '12.5' })
        .routePayCents,
    ).toBe(1250)
    expect(
      productPatchFromDraft({ ...emptyProductDraft(), routePay: '' })
        .routePayCents,
    ).toBe(0)
    expect(
      productInputFromDraft({ ...emptyProductDraft(), routePay: '3' })
        .routePayCents,
    ).toBe(300)
  })

  test('is loaded from the product as pesos', () => {
    expect(draftFromProduct(stored).routePay).toBe('12.50')
    expect(draftFromProduct({ ...stored, routePayCents: 0 }).routePay).toBe('')
  })

  test('reports an invalid amount', () => {
    expect(
      routePayError({ ...emptyProductDraft(), routePay: '' }),
    ).toBeUndefined()
    expect(
      routePayError({ ...emptyProductDraft(), routePay: '1.234' }),
    ).toBeString()
    expect(
      routePayError({ ...emptyProductDraft(), routePay: 'abc' }),
    ).toBeString()
  })
})

describe('category choice', () => {
  test('a new draft has none and must pick one', () => {
    const draft = emptyProductDraft()
    expect(draft.category).toBe('')
    expect(categoryError(draft)).toBe('Elige una categoría.')
    expect(categoryError({ category: 'Lácteos' })).toBeUndefined()
  })
})
