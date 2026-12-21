import { describe, expect, test } from 'bun:test'
import {
  changeOf,
  leftoverPrefill,
  mergeLines,
  remainingBase,
} from '#/modules/riders/lib/rider-sales'

describe('rider sales rules', () => {
  test('remaining never goes below zero', () => {
    expect(remainingBase(24, 10)).toBe(14)
    expect(remainingBase(24, 30)).toBe(0)
  })
  test('change is cash minus total', () => {
    expect(changeOf(10000, 8550)).toBe(1450)
    expect(changeOf(5000, 8550)).toBeLessThan(0)
  })
  test('merges repeated presentations', () => {
    expect(
      mergeLines([
        { presentationId: 'a', quantity: 1 },
        { presentationId: 'b', quantity: 2 },
        { presentationId: 'a', quantity: 3 },
      ]),
    ).toEqual([
      { presentationId: 'a', quantity: 4 },
      { presentationId: 'b', quantity: 2 },
    ])
  })
  test('leftover prefill splits boxes and units', () => {
    expect(leftoverPrefill(48, 10, 12)).toEqual({ boxes: '3', units: '2' })
    expect(leftoverPrefill(12, 12, 12)).toEqual({ boxes: '0', units: '0' })
  })
})
