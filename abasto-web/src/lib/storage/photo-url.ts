import { getObjectStorage } from './object-storage'
import type { ObjectStorage } from './object-storage'

/**
 * Public URL of a stored photo. A `photoKey` that is already an absolute https
 * URL is returned unchanged; object storage is only required (and configured
 * lazily) for a real object key.
 */
export function resolvePhotoUrl(
  key: string,
  storage?: Pick<ObjectStorage, 'publicUrl'>,
): string {
  if (key.startsWith('https://')) return key
  return (storage ?? getObjectStorage()).publicUrl(key)
}
