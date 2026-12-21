import { describe, expect, test } from 'bun:test'
import { missingStorageEnv, readStorageConfig } from './config'
import { maxImageBytes, validateImage } from './image-rules'
import { getObjectStorage } from './object-storage'

const env = {
  S3_ENDPOINT: 'http://127.0.0.1:55480',
  S3_BUCKET: 'abasto-media',
  S3_ACCESS_KEY_ID: 'k',
  S3_SECRET_ACCESS_KEY: 's',
  S3_PUBLIC_BASE_URL: 'http://127.0.0.1:55480/abasto-media/',
}

describe('readStorageConfig', () => {
  test('reads the settings, trims the public URL and defaults the rest', () => {
    expect(readStorageConfig(env)).toMatchObject({
      region: 'auto',
      forcePathStyle: true,
      publicBaseUrl: 'http://127.0.0.1:55480/abasto-media',
    })
    expect(
      readStorageConfig({ ...env, S3_FORCE_PATH_STYLE: 'false' })
        ?.forcePathStyle,
    ).toBe(false)
  })

  test('is null and names what is missing when not configured', () => {
    expect(readStorageConfig({ ...env, S3_BUCKET: ' ' })).toBeNull()
    expect(missingStorageEnv({})).toHaveLength(5)
  })

  test('getObjectStorage fails with a clear message when unconfigured', () => {
    expect(() => getObjectStorage({})).toThrow(
      'El almacenamiento de imágenes no está configurado.',
    )
  })
})

describe('validateImage', () => {
  const png = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0,
  ])
  const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0])
  const webp = Uint8Array.from([
    0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
  ])

  test('accepts jpeg, png and webp by content', () => {
    expect(validateImage(jpg).extension).toBe('jpg')
    expect(validateImage(png).contentType).toBe('image/png')
    expect(validateImage(webp).contentType).toBe('image/webp')
  })

  test('rejects other types, empty files and oversize files', () => {
    const text = new TextEncoder().encode('<svg></svg>')
    expect(() => validateImage(text)).toThrow('JPG, PNG o WebP')
    expect(() => validateImage(new Uint8Array())).toThrow('Elige una imagen')
    const big = new Uint8Array(maxImageBytes + 1)
    big.set(jpg)
    expect(() => validateImage(big)).toThrow('5 MB')
  })
})
