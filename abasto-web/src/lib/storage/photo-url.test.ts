import { describe, expect, test } from 'bun:test'
import { resolvePhotoUrl } from './photo-url'
import { withoutStorageEnv } from './testing'

const stub = { publicUrl: (key: string) => `https://media.test/${key}` }

describe('resolvePhotoUrl', () => {
  test('returns an absolute https key unchanged, without S3', async () => {
    const url = 'https://upload.wikimedia.org/store.jpg'
    await withoutStorageEnv(async () => {
      expect(resolvePhotoUrl(url)).toBe(url)
    })
    expect(resolvePhotoUrl(url, stub)).toBe(url)
  })

  test('resolves an object key through storage', () => {
    expect(resolvePhotoUrl('branches/a.jpg', stub)).toBe(
      'https://media.test/branches/a.jpg',
    )
  })

  test('treats anything but https as an object key', () => {
    expect(resolvePhotoUrl('http://x.test/a.jpg', stub)).toBe(
      'https://media.test/http://x.test/a.jpg',
    )
  })

  test('still requires S3 for an object key', async () => {
    await withoutStorageEnv(async () => {
      expect(() => resolvePhotoUrl('branches/a.jpg')).toThrow(
        'El almacenamiento de imágenes no está configurado.',
      )
    })
  })
})
