import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { categoryIcons } from '@abasto/store-contracts'

import {
  categoryIconOf,
  offeredCategoryIcons,
} from '#/modules/catalog/lib/category-icons'

const publicDir = join(import.meta.dir, '../../../../public')

describe('categoryIconOf', () => {
  test.each(offeredCategoryIcons)('%s has its own artwork', (key) => {
    expect(categoryIcons).toContain(key)
    const { src } = categoryIconOf(key)
    expect(src).toBe(`/category-icons/${key}.svg`)
    expect(existsSync(join(publicDir, src))).toBe(true)
  })

  test.each(['rocket', 'cleaning'])('key not offered %s is generic', (key) => {
    expect(categoryIconOf(key)).toEqual({
      label: 'Otros',
      src: '/category-icons/other.svg',
    })
  })
})
