import { describe, expect, test } from 'bun:test'

import {
  assignInput,
  cleanPhone,
  cancelAssignmentInput,
  createRiderInput,
  overviewInput,
  riderFileInput,
  setActiveInput,
  settleInput,
  updateRiderInput,
} from './rider-inputs'

describe('cleanPhone', () => {
  test('keeps 10 digits without separators; empty is null', () => {
    expect(cleanPhone(' (55) 1234-5678 ')).toBe('5512345678')
    expect(cleanPhone('  ')).toBeNull()
    expect(cleanPhone(undefined)).toBeNull()
    for (const bad of ['551234567', '55123456789', '55x2345678']) {
      expect(() => cleanPhone(bad)).toThrow(
        'El teléfono debe tener 10 dígitos.',
      )
    }
  })
})

describe('rider server inputs', () => {
  test('accept well-formed payloads', () => {
    expect(overviewInput.safeParse({}).success).toBe(true)
    expect(overviewInput.safeParse({ warehouseId: 'w' }).success).toBe(true)
    expect(
      createRiderInput.safeParse({
        warehouseId: 'w',
        name: 'Luis',
        username: 'luis',
        password: 'repartidor-1',
      }).success,
    ).toBe(true)
    // The public path always creates the account.
    expect(
      createRiderInput.safeParse({ warehouseId: 'w', name: 'Luis' }).success,
    ).toBe(false)
    expect(riderFileInput.safeParse({ riderId: 'r' }).success).toBe(true)
    expect(
      updateRiderInput.safeParse({ riderId: 'r', name: 'Luis' }).success,
    ).toBe(true)
    expect(
      setActiveInput.safeParse({ riderId: 'r', active: false }).success,
    ).toBe(true)
    expect(
      assignInput.safeParse({
        riderId: 'r',
        lines: [{ productId: 'p', boxes: 2, units: 1 }],
      }).success,
    ).toBe(true)
    expect(
      settleInput.safeParse({
        assignmentId: 'a',
        deliveredCents: 0,
        lines: [{ lineId: 'l', units: 3 }],
      }).success,
    ).toBe(true)
    expect(cancelAssignmentInput.safeParse({ assignmentId: 'a' }).success).toBe(
      true,
    )
  })

  test('refuse missing ids, fractional cents and non-numeric quantities', () => {
    expect(setActiveInput.safeParse({ riderId: 'r' }).success).toBe(false)
    expect(cancelAssignmentInput.safeParse({ assignmentId: '' }).success).toBe(
      false,
    )
    expect(
      settleInput.safeParse({
        assignmentId: 'a',
        deliveredCents: 1.5,
        lines: [],
      }).success,
    ).toBe(false)
    expect(
      assignInput.safeParse({
        riderId: 'r',
        lines: [{ productId: 'p', boxes: '2' }],
      }).success,
    ).toBe(false)
  })
})
