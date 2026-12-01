/** Bounds kept equal to the Better Auth username plugin in lib/auth. */
export const minUsernameLength = 3
export const maxUsernameLength = 30

/** Never shown: accounts without a real email store this one (email is unique and required). */
export const internalEmailDomain = 'users.abasto.internal'

export const normalizeUsername = (value: string) => value.trim().toLowerCase()

export const internalEmail = (username: string) =>
  `${username}@${internalEmailDomain}`

export const isInternalEmail = (email: string) =>
  email.endsWith(`@${internalEmailDomain}`)

/** The email worth showing: internal placeholders are hidden. */
export const visibleEmail = (email: string) =>
  isInternalEmail(email) ? null : email

/** One Spanish sentence describing what is wrong with a username, or null. */
export function usernameProblem(value: string): string | null {
  const username = normalizeUsername(value)
  if (!username) return 'Escribe el usuario.'
  if (username.length < minUsernameLength) {
    return `El usuario debe tener al menos ${minUsernameLength} caracteres.`
  }
  if (username.length > maxUsernameLength) {
    return `El usuario no puede pasar de ${maxUsernameLength} caracteres.`
  }
  if (!/^[a-z0-9_.]+$/.test(username)) {
    return 'El usuario solo puede tener letras, números, punto y guion bajo.'
  }
  return null
}
