/** S3-compatible storage settings (RustFS locally, Cloudflare R2 in production). */
export type StorageConfig = {
  endpoint: string
  region: string
  bucket: string
  accessKeyId: string
  secretAccessKey: string
  /** Where browsers and the app read objects; no trailing slash. */
  publicBaseUrl: string
  /** Path-style addressing (`endpoint/bucket/key`); RustFS needs it, R2 accepts it. */
  forcePathStyle: boolean
}

type Env = Record<string, string | undefined>

const required = [
  'S3_ENDPOINT',
  'S3_BUCKET',
  'S3_ACCESS_KEY_ID',
  'S3_SECRET_ACCESS_KEY',
  'S3_PUBLIC_BASE_URL',
] as const

/** Names of the required variables that are missing or blank. */
export function missingStorageEnv(env: Env): string[] {
  return required.filter((name) => !env[name]?.trim())
}

/** Reads the storage settings; `null` when any required variable is missing. */
export function readStorageConfig(env: Env): StorageConfig | null {
  if (missingStorageEnv(env).length > 0) return null
  return {
    endpoint: env.S3_ENDPOINT!.trim(),
    region: env.S3_REGION?.trim() || 'auto',
    bucket: env.S3_BUCKET!.trim(),
    accessKeyId: env.S3_ACCESS_KEY_ID!.trim(),
    secretAccessKey: env.S3_SECRET_ACCESS_KEY!.trim(),
    publicBaseUrl: env.S3_PUBLIC_BASE_URL!.trim().replace(/\/+$/, ''),
    forcePathStyle: env.S3_FORCE_PATH_STYLE?.trim() !== 'false',
  }
}
