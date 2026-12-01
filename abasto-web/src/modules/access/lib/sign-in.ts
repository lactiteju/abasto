import { authClient } from '#/lib/auth-client'

export const signInFallbackError =
  'No pudimos iniciar sesión. Intenta de nuevo.'

/** Better Auth answers in English: show Spanish copy for known failures only. */
export function signInMessage(error: { code?: string; status?: number }) {
  if (
    error.code === 'INVALID_EMAIL_OR_PASSWORD' ||
    error.code === 'INVALID_USERNAME_OR_PASSWORD'
  ) {
    return 'Usuario o contraseña incorrectos.'
  }
  if (error.code === 'ACCOUNT_DISABLED') {
    return 'Tu cuenta está desactivada. Comunícate con el almacén.'
  }
  if (error.status === 429) {
    return 'Demasiados intentos. Espera un momento e intenta de nuevo.'
  }
  return signInFallbackError
}

/** A typed identifier with an `@` is an email (the owner); anything else is a username. */
export function signInWithIdentifier(identifier: string, password: string) {
  const value = identifier.trim()
  return value.includes('@')
    ? authClient.signIn.email({ email: value, password })
    : authClient.signIn.username({ username: value, password })
}
