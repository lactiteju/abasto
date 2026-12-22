import { describe, expect, test } from 'bun:test'
import {
  addDays,
  canCancelDelivery,
  cancelDeadline,
  deliveryDateFor,
  entregasOpeningDate,
  localDate,
  normalizeCutoff,
} from '#/modules/deliveries/lib/delivery-date'

const tz = 'America/Mexico_City' // UTC-6, no DST since 2022
const at = (iso: string) => new Date(iso)

describe('deliveryDateFor', () => {
  test('before the cutoff delivers tomorrow', () => {
    // 19:59 local
    expect(deliveryDateFor(at('2026-12-22T01:59:00Z'), '20:00', tz)).toBe(
      '2026-12-22',
    )
  })

  test('at and after the cutoff delivers the day after', () => {
    expect(deliveryDateFor(at('2026-12-22T02:00:00Z'), '20:00', tz)).toBe(
      '2026-12-23',
    )
    expect(deliveryDateFor(at('2026-12-22T05:00:00Z'), '20:00', tz)).toBe(
      '2026-12-23',
    )
  })

  test('uses the warehouse calendar day around midnight, not UTC', () => {
    // 23:30 local on the 21st is already the 22nd in UTC
    expect(deliveryDateFor(at('2026-12-22T05:30:00Z'), '20:00', tz)).toBe(
      '2026-12-23',
    )
    // 00:30 local on the 22nd (06:30Z): before cutoff → the 23rd
    expect(deliveryDateFor(at('2026-12-22T06:30:00Z'), '20:00', tz)).toBe(
      '2026-12-23',
    )
  })

  test('rolls over months and years', () => {
    expect(deliveryDateFor(at('2026-12-31T20:00:00Z'), '20:00', tz)).toBe(
      '2027-01-01',
    )
    expect(deliveryDateFor(at('2027-01-01T04:00:00Z'), '20:00', tz)).toBe(
      '2027-01-02',
    )
  })

  test('honors a custom cutoff and other time zones', () => {
    expect(deliveryDateFor(at('2026-12-22T18:00:00Z'), '11:30', tz)).toBe(
      '2026-12-24',
    )
    expect(deliveryDateFor(at('2026-12-22T17:00:00Z'), '11:30', tz)).toBe(
      '2026-12-23',
    )
    expect(
      deliveryDateFor(at('2026-12-22T17:00:00Z'), '11:30', 'Asia/Tokyo'),
    ).toBe('2026-12-24')
  })

  test('rejects an invalid cutoff', () => {
    expect(() => deliveryDateFor(new Date(), '25:00', tz)).toThrow()
  })
})

describe('cancel window', () => {
  test('ends at the cutoff of the day before the delivery day', () => {
    expect(cancelDeadline('2026-12-22', '20:00', tz).toISOString()).toBe(
      '2026-12-22T02:00:00.000Z',
    )
    expect(cancelDeadline('2026-12-23', '20:00', tz).toISOString()).toBe(
      '2026-12-23T02:00:00.000Z',
    )
  })

  test('is open before and closed from the deadline', () => {
    expect(
      canCancelDelivery(at('2026-12-22T01:59:00Z'), '2026-12-22', '20:00', tz),
    ).toBe(true)
    expect(
      canCancelDelivery(at('2026-12-22T02:00:00Z'), '2026-12-22', '20:00', tz),
    ).toBe(false)
  })

  test('an order placed after the cutoff can still cancel until tomorrow cutoff', () => {
    const placed = at('2026-12-22T03:00:00Z') // 21:00 local → delivery the 23rd
    const date = deliveryDateFor(placed, '20:00', tz)
    expect(date).toBe('2026-12-23')
    expect(canCancelDelivery(placed, date, '20:00', tz)).toBe(true)
  })
})

describe('helpers', () => {
  test('normalizeCutoff and addDays', () => {
    expect(normalizeCutoff('20:00:00')).toBe('20:00')
    expect(normalizeCutoff('8:00')).toBeNull()
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
  })
})

describe('entregasOpeningDate', () => {
  const base = {
    today: '2026-12-21',
    orderDate: '2026-12-22',
    hasOpenOutingToday: false,
    waitingDates: [] as string[],
  }
  const open = (over: Partial<typeof base>) =>
    entregasOpeningDate({ ...base, ...over })
  test('opens on today while an outing of today is open', () => {
    expect(
      open({ hasOpenOutingToday: true, waitingDates: ['2026-12-22'] }),
    ).toBe('2026-12-21')
  })
  test('opens on today when orders wait for today', () => {
    expect(open({ waitingDates: ['2026-12-22', '2026-12-21'] })).toBe(
      '2026-12-21',
    )
  })
  test('then on the order delivery day when orders wait for it', () => {
    expect(
      open({
        orderDate: '2026-12-23',
        waitingDates: ['2026-12-19', '2026-12-22', '2026-12-23'],
      }),
    ).toBe('2026-12-23')
  })
  test('then on the nearest later waiting day', () => {
    expect(
      open({ waitingDates: ['2026-12-28', '2026-12-19', '2026-12-24'] }),
    ).toBe('2026-12-24')
  })
  test('then on the latest overdue waiting day', () => {
    expect(
      open({ waitingDates: ['2026-12-15', '2026-12-19', '2026-12-10'] }),
    ).toBe('2026-12-19')
  })
  test('opens on the order delivery day when nothing waits', () => {
    expect(open({})).toBe('2026-12-22')
  })
  test('localDate reads the warehouse calendar day', () => {
    expect(localDate(at('2026-12-22T03:00:00Z'), tz)).toBe('2026-12-21')
  })
})
