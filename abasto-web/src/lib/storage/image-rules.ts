import { AppError } from '#/lib/errors'

export const maxImageBytes = 5 * 1024 * 1024

export type ImageKind = { contentType: string; extension: string }

/** Detects jpeg, png or webp from the file's own bytes (the client type is not trusted). */
export function sniffImage(bytes: Uint8Array): ImageKind | null {
  const startsWith = (...signature: number[]) =>
    signature.every((byte, index) => bytes[index] === byte)
  if (startsWith(0xff, 0xd8, 0xff)) {
    return { contentType: 'image/jpeg', extension: 'jpg' }
  }
  if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    return { contentType: 'image/png', extension: 'png' }
  }
  // RIFF....WEBP
  if (
    startsWith(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { contentType: 'image/webp', extension: 'webp' }
  }
  return null
}

/** Checks size and real type; throws a Spanish AppError otherwise. */
export function validateImage(bytes: Uint8Array): ImageKind {
  if (bytes.byteLength === 0) {
    throw new AppError('invalid', 'Elige una imagen para subir.')
  }
  if (bytes.byteLength > maxImageBytes) {
    throw new AppError('invalid', 'La imagen debe pesar 5 MB o menos.')
  }
  const kind = sniffImage(bytes)
  if (!kind) {
    throw new AppError('invalid', 'La imagen debe ser JPG, PNG o WebP.')
  }
  return kind
}
