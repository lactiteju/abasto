import { describe, expect, test } from 'bun:test'
import {
  effectiveMarkedAt,
  reasonText,
  rescheduleDate,
  runSummary,
} from '#/modules/deliveries/lib/stop-marks'

describe('effectiveMarkedAt', () => {
  const now = new Date('2026-12-23T18:00:00Z')
  test('keeps a past client time, caps the future, falls back on garbage', () => {
    const past = new Date('2026-12-23T16:30:00Z')
    expect(effectiveMarkedAt(past, now)).toBe(past)
    expect(effectiveMarkedAt(new Date('2026-12-24T00:00:00Z'), now)).toBe(now)
    expect(effectiveMarkedAt(new Date('nope'), now)).toBe(now)
    expect(effectiveMarkedAt(undefined, now)).toBe(now)
  })
})

describe('reasonText', () => {
  test('adds the note only to "Otro"', () => {
    expect(reasonText('Otro', ' puerta cerrada ')).toBe('Otro: puerta cerrada')
    expect(reasonText('Otro', '  ')).toBe('Otro')
    expect(reasonText('No estaba', 'x')).toBe('No estaba')
  })
})

describe('rescheduleDate', () => {
  test('is the day after the plan, or the next delivery day when later', () => {
    const early = new Date('2026-12-22T15:00:00Z') // 09:00 local
    expect(
      rescheduleDate('2026-12-23', early, '20:00', 'America/Mexico_City'),
    ).toBe('2026-12-24')
    const stale = new Date('2026-12-30T15:00:00Z')
    expect(
      rescheduleDate('2026-12-23', stale, '20:00', 'America/Mexico_City'),
    ).toBe('2026-12-31')
  })
})

describe('runSummary', () => {
  test('counts statuses and compares reported against collected cash', () => {
    const settled = new Date()
    const summary = runSummary([
      {
        status: 'Entregado',
        totalCents: 10_000,
        cashReportedCents: 10_500,
        settledAt: settled,
      },
      {
        status: 'Entregado',
        totalCents: 5_000,
        cashReportedCents: null,
        settledAt: null,
      },
      {
        status: 'No entregado',
        totalCents: 7_000,
        cashReportedCents: null,
        settledAt: null,
      },
      {
        status: 'Pendiente',
        totalCents: 1_000,
        cashReportedCents: null,
        settledAt: null,
      },
    ])
    expect(summary).toEqual({
      delivered: 2,
      failed: 1,
      pending: 1,
      unsettled: 1,
      expectedCents: 15_000,
      reportedCents: 15_500,
      collectedCents: 10_000,
    })
  })
})
