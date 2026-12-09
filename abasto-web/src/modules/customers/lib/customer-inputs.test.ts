import { describe, expect, test } from 'bun:test'
import { parseInput } from '#/lib/boundary'
import { AppError } from '#/lib/errors'
import {
  customerOrdersInput,
  saveCustomerInput,
} from '#/modules/customers/lib/customer-inputs'

const valid = {
  name: 'La Esquinita',
  contact: '',
  phone: '',
  notes: '',
  addresses: [],
  active: true,
  rules: [{ presentationId: 'p1', minQuantity: 5, discountBps: 1000 }],
}
const fails = (schema: Parameters<typeof parseInput>[0], data: unknown) => {
  try {
    parseInput(schema, data)
  } catch (error) {
    return error instanceof AppError && error.code === 'invalid'
  }
  return false
}

describe('customer server function inputs', () => {
  test('accepts a create and an edit', () => {
    expect(parseInput(saveCustomerInput, valid)).toEqual(valid)
    expect(parseInput(saveCustomerInput, { ...valid, id: 'c1' }).id).toBe('c1')
    // Customers have no credit: a stray credit field never reaches the service.
    expect(
      parseInput(saveCustomerInput, {
        ...valid,
        credit: { enabled: true, limitCents: 5000, termsDays: 7 },
      }),
    ).toEqual(valid)
  })

  test('rejects malformed shapes', () => {
    expect(fails(saveCustomerInput, { ...valid, name: 5 })).toBe(true)
    expect(
      fails(saveCustomerInput, {
        ...valid,
        rules: [{ presentationId: 'p1', minQuantity: 1.5 }],
      }),
    ).toBe(true)
    expect(fails(saveCustomerInput, { ...valid, addresses: 'Calle 1' })).toBe(
      true,
    )
  })

  test('orders of a customer need an id', () => {
    const scope = { customerId: 'c1', warehouseId: 'w1' }
    expect(parseInput(customerOrdersInput, scope)).toEqual(scope)
    expect(fails(customerOrdersInput, {})).toBe(true)
    expect(fails(customerOrdersInput, { ...scope, customerId: '' })).toBe(true)
    expect(fails(customerOrdersInput, { customerId: 'c1' })).toBe(true)
  })
})
