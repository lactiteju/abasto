import { describe, expect, test } from 'bun:test'
import {
  ageLabel,
  headingFrom,
  initials,
  isStale,
} from '#/modules/riders/lib/live-position'

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 22, 12, minutes))

describe('age', () => {
  test('labels the age in minutes and hours', () => {
    expect(ageLabel(at(0), at(0))).toBe('ahora')
    expect(ageLabel(at(0), at(2))).toBe('hace 2 min')
    expect(ageLabel(at(0), at(65))).toBe('hace 1 h 5 min')
    expect(ageLabel(at(0), at(120))).toBe('hace 2 h')
    expect(ageLabel(at(5), at(0))).toBe('ahora')
  })

  test('is stale only after more than 10 minutes', () => {
    expect(isStale(at(0), at(10))).toBe(false)
    expect(isStale(at(0), at(11))).toBe(true)
  })
})

test('initials of one or several words', () => {
  expect(initials('Rosa Pérez')).toBe('RP')
  expect(initials('rosa')).toBe('RO')
  expect(initials('  ')).toBe('?')
})

describe('headingFrom', () => {
  const latest = { latitude: 19.01, longitude: -99.1, recordedAt: at(2) }
  test('points north when the rider moved north', () => {
    const before = { latitude: 19.0, longitude: -99.1, recordedAt: at(1) }
    expect(headingFrom(latest, [before])).toBe(0)
  })
  test('points east when the rider moved east', () => {
    const before = { latitude: 19.01, longitude: -99.11, recordedAt: at(1) }
    expect(headingFrom(latest, [before])).toBe(90)
  })
  test('has no heading without a fix, or when barely moved', () => {
    expect(headingFrom(latest, [])).toBeNull()
    const still = { latitude: 19.01001, longitude: -99.1, recordedAt: at(1) }
    expect(headingFrom(latest, [still])).toBeNull()
  })
  test('skips a jittery near fix for an older far one', () => {
    const near = {
      latitude: 19.01001,
      longitude: -99.1,
      recordedAt: new Date(at(1).getTime() + 30_000),
    }
    const far = { latitude: 19.0, longitude: -99.1, recordedAt: at(0) }
    expect(headingFrom(latest, [near, far])).toBe(0)
  })
})
