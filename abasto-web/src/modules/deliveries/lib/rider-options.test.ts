import { expect, test } from 'bun:test'
import { riderOptions } from '#/modules/deliveries/lib/rider-options'

const rider = (id: string, onRoute = false) => ({ id, name: id, onRoute })
const run = (
  riderId: string,
  ...statuses: Array<'Pendiente' | 'Entregado' | 'No entregado'>
) => ({
  riderId,
  distanceKm: 12.5,
  stops: statuses.map((status) => ({ status })),
})

test('free riders first with their load; the rest say why they are blocked', () => {
  expect(
    riderOptions(
      [rider('sale', true), rider('out'), rider('free'), rider('loaded')],
      [run('out', 'Entregado', 'Pendiente'), run('loaded', 'Pendiente')],
    ).map(({ id, blocked, note }) => [id, blocked, note]),
  ).toEqual([
    ['free', false, 'Libre'],
    ['loaded', false, 'Ya lleva 1 pedido · 12.5 km'],
    ['sale', true, 'Tiene una venta en ruta: liquídala primero'],
    ['out', true, 'Ya salió a repartir este día'],
  ])
})
