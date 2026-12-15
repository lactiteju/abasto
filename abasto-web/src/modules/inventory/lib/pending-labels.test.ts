import { describe, expect, test } from 'bun:test'
import { sortOrdersForFilter } from '#/modules/inventory/lib/pending-labels'

const at = (iso: string) => new Date(iso)
const orders = [
  { id: 'w', status: 'Pedido', createdAt: at('2026-11-05'), receivedAt: null },
  {
    id: 'r1',
    status: 'Recibido',
    createdAt: at('2026-11-01'),
    receivedAt: at('2026-11-20'),
  },
  {
    id: 'r2',
    status: 'Recibido',
    createdAt: at('2026-11-02'),
    receivedAt: at('2026-11-10'),
  },
  {
    id: 'c',
    status: 'Cancelado',
    createdAt: at('2026-11-03'),
    receivedAt: null,
  },
]

describe('sortOrdersForFilter', () => {
  test('received: only those, newest reception first', () => {
    expect(sortOrdersForFilter(orders, 'Recibido').map((o) => o.id)).toEqual([
      'r1',
      'r2',
    ])
  })
  test('todos: every status by creation date, newest first', () => {
    expect(sortOrdersForFilter(orders, 'Todos').map((o) => o.id)).toEqual([
      'w',
      'c',
      'r2',
      'r1',
    ])
  })
  test('one status keeps its own', () => {
    expect(sortOrdersForFilter(orders, 'Pedido').map((o) => o.id)).toEqual([
      'w',
    ])
  })
})
