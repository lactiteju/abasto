import { describe, expect, test } from 'bun:test'
import {
  draftOf,
  toDeliveryPayload,
} from '#/modules/deliveries/lib/ring-form'

describe('toDeliveryPayload', () => {
  test('parses coordinates and rings into cents', () => {
    expect(
      toDeliveryPayload({
        latitude: '19.43',
        longitude: '-99.13',
        rings: [{ maxKm: '3', fee: '25.50' }],
      }),
    ).toEqual({
      ok: true,
      value: {
        latitude: 19.43,
        longitude: -99.13,
        rings: [{ maxKm: 3, feeCents: 2550 }],
      },
    })
  })

  test('no coordinates means no delivery, both or neither', () => {
    expect(
      toDeliveryPayload({ latitude: '', longitude: '', rings: [] }),
    ).toEqual({
      ok: true,
      value: { latitude: null, longitude: null, rings: [] },
    })
    expect(
      toDeliveryPayload({ latitude: '19', longitude: '', rings: [] }).ok,
    ).toBe(false)
  })

  test('rejects an empty or non-positive distance and a negative fee', () => {
    const base = { latitude: '19', longitude: '-99' }
    expect(
      toDeliveryPayload({ ...base, rings: [{ maxKm: '', fee: '10' }] }).ok,
    ).toBe(false)
    expect(
      toDeliveryPayload({ ...base, rings: [{ maxKm: '0', fee: '10' }] }).ok,
    ).toBe(false)
    expect(
      toDeliveryPayload({ ...base, rings: [{ maxKm: '2', fee: '-5' }] }).ok,
    ).toBe(false)
  })

  test('draftOf round-trips', () => {
    const draft = draftOf({
      latitude: 19.4,
      longitude: -99.1,
      rings: [{ maxKm: 2.5, feeCents: 3000 }],
    })
    expect(draft.rings).toEqual([{ maxKm: '2.5', fee: '30.00' }])
  })
})
