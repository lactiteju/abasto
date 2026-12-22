import { describe, expect, test } from 'bun:test'

import {
  deliveryDue,
  expiresSoon,
  orderNextStep,
} from '#/modules/counter/lib/order-next-step'

const pickup = { status: 'Reservado', fulfillment: 'pickup' } as const
const delivery = { status: 'Reservado', fulfillment: 'delivery' } as const

describe('orderNextStep', () => {
  test('a reserved pickup order is charged and handed over', () => {
    expect(orderNextStep(pickup)).toBe('charge')
  })

  test('a delivery goes rider, on the way, delivered', () => {
    expect(
      orderNextStep(delivery, { status: 'Pendiente', riderId: null }),
    ).toBe('assign')
    expect(
      orderNextStep(delivery, { status: 'Pendiente', riderId: 'r1' }),
    ).toBe('dispatch')
    expect(
      orderNextStep(delivery, { status: 'En camino', riderId: 'r1' }),
    ).toBe('deliver')
  })

  test('nothing is offered without delivery data or on closed orders', () => {
    expect(orderNextStep(delivery)).toBeNull()
    for (const status of ['Recogido', 'Cancelado', 'Vencido'] as const) {
      expect(orderNextStep({ status, fulfillment: 'pickup' })).toBeNull()
      expect(
        orderNextStep(
          { status, fulfillment: 'delivery' },
          { status: 'Entregado', riderId: 'r1' },
        ),
      ).toBeNull()
    }
  })
})

describe('deliveryDue', () => {
  // 11 p. m. of the 21st in Mexico City, already the 22nd in UTC.
  const now = new Date('2026-12-22T05:00:00Z')

  test('names today and tomorrow by the Mexico City day', () => {
    expect(deliveryDue('2026-12-21', now)).toEqual({
      label: 'Entregar hoy',
      late: false,
    })
    expect(deliveryDue('2026-12-22', now)).toEqual({
      label: 'Entregar mañana',
      late: false,
    })
  })

  test('later days are spelled out and past days are late', () => {
    expect(deliveryDue('2026-12-23', now)).toEqual({
      label: 'Entregar miércoles, 23 de diciembre',
      late: false,
    })
    expect(deliveryDue('2026-12-20', now)).toEqual({
      label: 'Atrasado: era para domingo, 20 de diciembre',
      late: true,
    })
  })
})

describe('expiresSoon', () => {
  const now = new Date('2026-12-21T12:00:00Z')
  test('warns from three hours before the expiry', () => {
    expect(expiresSoon(new Date('2026-12-21T15:00:00Z'), now)).toBe(true)
    expect(expiresSoon(new Date('2026-12-21T15:01:00Z'), now)).toBe(false)
  })
})
