import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { AppError } from '#/lib/errors'
import { missingStorageEnv, readStorageConfig } from './config'
import type { StorageConfig } from './config'

/** What the app needs from object storage; tests supply an in-memory one. */
export type ObjectStorage = {
  put: (key: string, body: Uint8Array, contentType: string) => Promise<void>
  delete: (key: string) => Promise<void>
  publicUrl: (key: string) => string
  /** The object key behind one of our public URLs, or `null` for foreign URLs. */
  keyFromUrl: (url: string) => string | null
}

export function createObjectStorage(config: StorageConfig): ObjectStorage {
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  })
  const prefix = `${config.publicBaseUrl}/`
  return {
    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          // Keys are unique per upload, so the object never changes.
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      )
    },
    async delete(key) {
      await client.send(
        new DeleteObjectCommand({ Bucket: config.bucket, Key: key }),
      )
    },
    publicUrl: (key) => `${prefix}${key}`,
    keyFromUrl: (url) =>
      url.startsWith(prefix) ? url.slice(prefix.length) : null,
  }
}

let cached: ObjectStorage | undefined

/** The configured storage; fails with a clear message when env vars are missing. */
export function getObjectStorage(
  env: Record<string, string | undefined> = process.env,
): ObjectStorage {
  const config = readStorageConfig(env)
  if (!config) {
    console.error(
      `Object storage is not configured; missing: ${missingStorageEnv(env).join(', ')}`,
    )
    throw new AppError(
      'invalid',
      'El almacenamiento de imágenes no está configurado.',
    )
  }
  return (cached ??= createObjectStorage(config))
}
