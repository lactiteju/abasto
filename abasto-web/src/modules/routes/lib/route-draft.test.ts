import { describe, expect, test } from 'bun:test'

import {
  addPoint,
  draftFromPoints,
  isDirty,
  relabelPoint,
  relocatePoint,
  removePoint,
  reorderPoint,
  toSaveInput,
} from '#/modules/routes/lib/route-draft'

const saved = [
  { latitude: 1, longitude: 2, label: 'A' },
  { latitude: 3, longitude: 4, label: 'B' },
  { latitude: 5, longitude: 6, label: '' },
]

describe('route draft', () => {
  test('a fresh draft is not dirty and gives unique keys', () => {
    const draft = draftFromPoints(saved)
    expect(isDirty(saved, draft)).toBe(false)
    expect(new Set(draft.map(({ key }) => key)).size).toBe(3)
  })

  test('adding appends an unlabeled point', () => {
    const draft = addPoint(draftFromPoints(saved), 7, 8)
    expect(draft).toHaveLength(4)
    expect(draft[3]).toMatchObject({ latitude: 7, longitude: 8, label: '' })
    expect(isDirty(saved, draft)).toBe(true)
  })

  test('removing drops only that point', () => {
    const draft = removePoint(draftFromPoints(saved), 1)
    expect(draft.map(({ label }) => label)).toEqual(['A', ''])
  })

  test('reordering moves a point and ignores out-of-range targets', () => {
    const draft = draftFromPoints(saved)
    expect(reorderPoint(draft, 0, 2).map(({ label }) => label)).toEqual([
      'B',
      '',
      'A',
    ])
    expect(reorderPoint(draft, 2, 1).map(({ label }) => label)).toEqual([
      'A',
      '',
      'B',
    ])
    expect(reorderPoint(draft, 0, -1)).toEqual(draft)
    expect(reorderPoint(draft, 0, 3)).toEqual(draft)
    expect(reorderPoint(draft, 5, 0)).toEqual(draft)
  })

  test('reordering marks dirty and returning to the original is clean', () => {
    const draft = draftFromPoints(saved)
    const moved = reorderPoint(draft, 0, 1)
    expect(isDirty(saved, moved)).toBe(true)
    expect(isDirty(saved, reorderPoint(moved, 1, 0))).toBe(false)
  })

  test('relabel and relocate edit one point; whitespace-only label changes are not dirty', () => {
    const draft = draftFromPoints(saved)
    expect(relabelPoint(draft, 0, 'Casa')[0].label).toBe('Casa')
    expect(isDirty(saved, relabelPoint(draft, 0, 'A '))).toBe(false)
    const moved = relocatePoint(draft, 1, 9, 10)
    expect(moved[1]).toMatchObject({ latitude: 9, longitude: 10 })
    expect(isDirty(saved, moved)).toBe(true)
  })

  test('save input trims labels and drops keys', () => {
    const draft = relabelPoint(draftFromPoints(saved), 0, '  Tienda ')
    expect(toSaveInput(draft)[0]).toEqual({
      latitude: 1,
      longitude: 2,
      label: 'Tienda',
    })
  })
})
