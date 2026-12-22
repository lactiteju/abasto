import { describe, expect, test } from 'bun:test'

import { searchOrders } from '#/modules/counter/lib/order-search'

const orders = [
  {
    id: '537ba677-0000-4000-8000-000000000000',
    customerName: 'Cremería Los Pinos',
  },
  {
    id: '086f16ae-0000-4000-8000-000000000000',
    customerName: 'Tienda Amatepec',
  },
]
const found = (query: string) =>
  searchOrders(orders, query).map((order) => order.customerName)

describe('searchOrders', () => {
  test('a blank search keeps every order', () => {
    expect(found('  ')).toHaveLength(2)
  })

  test('matches the customer without accents or case', () => {
    expect(found('cremeria')).toEqual(['Cremería Los Pinos'])
  })

  test('matches the order code with or without its prefix', () => {
    expect(found('PED-086F')).toEqual(['Tienda Amatepec'])
    expect(found('537ba')).toEqual(['Cremería Los Pinos'])
  })

  test('no match gives an empty list', () => {
    expect(found('zzz')).toEqual([])
  })
})
